create table if not exists app_meta (
  id                   int primary key default 1,
  admin_identifiant    text not null,
  admin_password_hash  text not null,
  admin_nom            text not null,
  admin_role           text not null,
  constraint app_meta_singleton check (id = 1)
);

create table if not exists societes (
  id             uuid primary key default gen_random_uuid(),
  raison_sociale text not null,
  rne            text not null default '',
  tva            text not null default '',
  theme          text not null default 'PME',
  code           text not null,
  identifiant    text not null default '',
  mot_de_passe   text not null default '',
  statut         text not null default 'actif',
  telephone      text not null default '',
  email          text not null default '',
  adresse        text not null default '',
  cree_le        date not null default current_date
);

create table if not exists employes (
  id                 uuid primary key default gen_random_uuid(),
  nom                text not null,
  prenom             text not null,
  identifiant        text not null unique,
  mot_de_passe       text not null,
  type               text not null default 'Assistant',
  email              text not null default '',
  statut             text not null default 'actif',
  societes_assignees jsonb not null default '[]'::jsonb,
  permissions        jsonb not null default '{}'::jsonb,
  cree_le            date not null default current_date
);

create table if not exists noeuds (
  id          uuid primary key default gen_random_uuid(),
  libelle     text not null,
  description text not null default '',
  type        text not null default 'dossier',
  societe_id  uuid references societes(id) on delete cascade,
  parent_id   uuid references noeuds(id) on delete cascade,
  format      text,
  taille      text,
  data_url    text,
  maj_le      date not null default current_date
);

create table if not exists messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id text not null,
  auteur_id       text not null,
  contenu         text not null default '',
  envoye_le       timestamptz not null default now(),
  statut          text not null default 'envoye',
  piece_jointe    jsonb
);

create table if not exists journal (
  id     uuid primary key default gen_random_uuid(),
  at     timestamptz not null default now(),
  actor  text not null,
  action text not null,
  entity text not null,
  label  text not null
);

-- Conversations de groupe (les conversations directes restent dérivées : conv-<employeId>)
create table if not exists conversations (
  id         uuid primary key default gen_random_uuid(),
  type       text not null default 'groupe',
  titre      text not null default '',
  membre_ids jsonb not null default '[]'::jsonb,
  cree_le    timestamptz not null default now()
);

-- Collecte de pièces : classeur que le comptable confie au client pour saisie.
-- Une collecte = 1 société + 1 période ; onglets demandés = jsonb de clés.
create table if not exists collectes (
  id          uuid primary key default gen_random_uuid(),
  societe_id  uuid not null references societes(id) on delete cascade,
  periode     text not null,
  statut      text not null default 'brouillon', -- brouillon | transmis | valide | a_corriger
  onglets     jsonb not null default '[]'::jsonb,
  devise      text not null default 'TND',
  cree_le     timestamptz not null default now(),
  maj_le      timestamptz not null default now(),
  transmis_le timestamptz,
  valide_le   timestamptz
);

-- Une ligne de checklist par onglet demandé (commentaire client + suivi +
-- statut de récap propre à CE tableau — l'envoi au client se fait tableau
-- par tableau, indépendamment des autres, pas globalement pour toute la
-- collecte : voir collectes.recap_statut, conservée mais plus lue/écrite,
-- devenue une agrégation calculée côté app à partir de ces lignes).
create table if not exists collecte_sections (
  id           uuid primary key default gen_random_uuid(),
  collecte_id  uuid not null references collectes(id) on delete cascade,
  onglet       text not null,
  commentaire  text not null default '',
  recap_statut text not null default 'none', -- none | envoye | repondu
  unique (collecte_id, onglet)
);
alter table collecte_sections add column if not exists recap_statut text not null default 'none';
-- Suivi de la checklist : pièce cochée « reçue » à la main (sans lignes saisies), date de suivi et total saisis.
-- Une pièce dont le tableau contient des lignes est reçue d'office, avec la date et le total calculés.
alter table collecte_sections add column if not exists recu_manuel boolean not null default false;
alter table collecte_sections add column if not exists date_suivi date;
alter table collecte_sections add column if not exists total_saisi numeric;

-- Circuit par tableau : le client transmet CHAQUE tableau au cabinet (même incomplet), le cabinet le valide ou le renvoie
-- avec un motif, un tableau validé peut être archivé. Les collectes déjà en cours reprennent le statut de la collecte.
alter table collecte_sections add column if not exists statut text; -- brouillon | transmis | a_corriger | valide | archive
alter table collecte_sections add column if not exists transmis_le timestamptz;
alter table collecte_sections add column if not exists valide_le timestamptz;
alter table collecte_sections add column if not exists motif_renvoi text not null default '';
insert into collecte_sections (collecte_id, onglet)
  select c.id, o from collectes c, jsonb_array_elements_text(c.onglets) o
  where not exists (select 1 from collecte_sections s where s.collecte_id = c.id and s.onglet = o);
update collecte_sections s set statut = case when c.statut in ('transmis','valide','archive','a_corriger') then c.statut else 'brouillon' end
  from collectes c where c.id = s.collecte_id and s.statut is null;
update collecte_sections set statut = 'brouillon' where statut is null;
alter table collecte_sections alter column statut set default 'brouillon';
-- Archivage de la collecte entière : l'état de chaque tableau est gardé pour le désarchivage (ajout seulement).
alter table collecte_sections add column if not exists statut_avant_archive text;
alter table collecte_sections add column if not exists recap_avant_archive text;

-- Lignes de saisie d'un onglet (schéma des colonnes défini côté code).
create table if not exists collecte_lignes (
  id          uuid primary key default gen_random_uuid(),
  collecte_id uuid not null references collectes(id) on delete cascade,
  onglet      text not null,
  ordre       int not null default 0,
  data        jsonb not null default '{}'::jsonb,
  cree_le     timestamptz not null default now()
);

-- Récap d'anomalies : notes libres + cases manquantes ciblées + réponses du client.
create table if not exists collecte_notes (
  id          uuid primary key default gen_random_uuid(),
  collecte_id uuid not null references collectes(id) on delete cascade,
  onglet      text not null default '',
  kind        text not null default 'note',   -- note | manque | reponse
  parent_id   uuid,                            -- kind=reponse -> id du manque
  auteur      text not null default 'admin',   -- admin | client
  ref         text not null default '',        -- kind=manque : « Ligne 3 · Montant »
  cible_ordre int,                             -- kind=manque : index de ligne (null = tableau entier)
  cible_col   text,                            -- kind=manque : clé de colonne (null = tableau entier)
  texte       text not null default '',
  resolu      boolean not null default false,
  cree_le     timestamptz not null default now()
);
alter table collecte_notes add column if not exists cible_ordre int;
alter table collecte_notes add column if not exists cible_col text;

-- Pièces jointes réellement déposées (PDF/photo), au niveau de la collecte
-- ou rattachées à un onglet précis (onglet = '' -> pièce générale).
create table if not exists collecte_fichiers (
  id          uuid primary key default gen_random_uuid(),
  collecte_id uuid not null references collectes(id) on delete cascade,
  onglet      text not null default '',
  nom         text not null,
  format      text,
  taille      text,
  data_url    text not null,
  depose_par  text not null default '',
  cree_le     timestamptz not null default now()
);

-- Pièce demandée au client par le cabinet (sans pièce jointe) : une note, puis le client répond en ajoutant le document.
alter table collecte_fichiers add column if not exists demande_id uuid;
create table if not exists collecte_demandes_pieces (
  id          uuid primary key default gen_random_uuid(),
  collecte_id uuid not null references collectes(id) on delete cascade,
  texte       text not null,
  demande_par text not null default '',
  categorie   text not null default 'client',      -- client | fournisseur (deux demandes indépendantes)
  tiers       text not null default '',            -- nom du client / fournisseur concerné (facultatif)
  statut      text not null default 'en_attente',   -- en_attente | fournie
  fournie_par text not null default '',
  fournie_le  timestamptz,
  cree_le     timestamptz not null default now()
);

alter table collecte_demandes_pieces add column if not exists categorie text not null default 'client';
alter table collecte_demandes_pieces add column if not exists tiers text not null default '';

-- Bordereaux bancaires : registre interne du cabinet (comptable seul).
-- 1 bordereau = 1 opération bancaire groupant plusieurs lignes.
create table if not exists bordereaux (
  id             uuid primary key default gen_random_uuid(),
  type           text not null default 'remise_cheque', -- virement | remise_traite | remise_cheque
  volet          text not null default 'client',        -- client (411) | fournisseur (401)
  numero         text not null default '',
  date_operation date,
  pointe         boolean not null default false,
  note           text not null default '',
  cree_le        timestamptz not null default now(),
  maj_le         timestamptz not null default now()
);

create table if not exists bordereau_lignes (
  id           uuid primary key default gen_random_uuid(),
  bordereau_id uuid not null references bordereaux(id) on delete cascade,
  ordre        int not null default 0,
  cheque       text not null default '',
  tiers        text not null default '',
  montant      numeric not null default 0,
  facture      text not null default '',
  remarque     text not null default ''
);

-- Gestion de stock (par société) : une ligne = un mouvement (dossier)
-- achat + vente appariés. Une facture pouvant lister plusieurs
-- marchandises/quantités, le détail produit vit dans stock_lignes
-- (ci-dessous) ; l'écart (doit tendre vers 0 — régime suspensif douanier :
-- tout ce qui est acheté doit être revendu/réexporté) se calcule par
-- désignation à partir de ces lignes, pas des colonnes achat_quantite/
-- vente_quantite ci-dessous, conservées uniquement pour ne pas perdre les
-- mouvements saisis avant l'introduction de stock_lignes (voir migration
-- plus bas) — plus lues ni écrites par l'application.
create table if not exists stock_mouvements (
  id                    uuid primary key default gen_random_uuid(),
  societe_id            uuid not null references societes(id) on delete cascade,
  ordre                 int not null default 0,
  nature_marchandise    text not null default '',

  achat_date            date,
  achat_num_facture     text not null default '',
  achat_doc_type        text not null default '',
  fournisseur           text not null default '',
  achat_quantite        numeric not null default 0,
  achat_pu              numeric not null default 0,
  achat_montant_devise  numeric not null default 0,
  achat_devise          text not null default 'EUR',
  achat_cours           numeric not null default 0,
  achat_montant_tnd     numeric not null default 0,

  vente_date            date,
  vente_num_facture     text not null default '',
  vente_doc_type        text not null default '',
  client                text not null default '',
  vente_quantite        numeric not null default 0,
  vente_pu              numeric not null default 0,
  vente_montant_devise  numeric not null default 0,
  vente_devise          text not null default 'EUR',
  vente_cours           numeric not null default 0,
  vente_montant_tnd     numeric not null default 0,

  douane_num_declaration text not null default '',
  douane_date           date,
  douane_regime         text not null default '',
  douane_reference      text not null default '',

  -- Document source (PDF/image, encodé en data URL) conservé pour pouvoir
  -- comparer les chiffres saisis/extraits à la pièce d'origine.
  achat_doc_data_url    text,
  vente_doc_data_url    text,
  douane_doc_data_url   text,

  note                  text not null default '',
  cree_le               timestamptz not null default now(),
  maj_le                timestamptz not null default now()
);
alter table stock_mouvements add column if not exists achat_doc_data_url text;
alter table stock_mouvements add column if not exists vente_doc_data_url text;
alter table stock_mouvements add column if not exists douane_doc_data_url text;
-- Taux de change appliqué par la douane (TND pour 1 unité de devise) et valeur
-- en douane en TND, lus sur la déclaration (moteur RUSPINA) ou saisis à la main.
alter table stock_mouvements add column if not exists douane_taux_change numeric not null default 0;
alter table stock_mouvements add column if not exists douane_valeur_tnd numeric not null default 0;
-- PTFN (montant déclaré), exportateur et importateur lus sur la déclaration douanière.
alter table stock_mouvements add column if not exists douane_ptfn numeric not null default 0;
alter table stock_mouvements add column if not exists douane_exportateur text not null default '';
alter table stock_mouvements add column if not exists douane_importateur text not null default '';

-- Lignes de produits d'un mouvement (plusieurs par mouvement, achat ET
-- vente séparément) : une facture liste souvent plusieurs marchandises à
-- des quantités différentes, pas une seule (voir commentaire sur
-- stock_mouvements). L'écart se calcule côté application en regroupant les
-- lignes achat/vente par désignation.
create table if not exists stock_lignes (
  id                uuid primary key default gen_random_uuid(),
  mouvement_id      uuid not null references stock_mouvements(id) on delete cascade,
  categorie         text not null check (categorie in ('achat', 'vente')),
  ordre             int not null default 0,
  designation       text not null default '',
  quantite          numeric not null default 0,
  prix_unitaire     numeric not null default 0,
  montant_devise    numeric not null default 0,
  montant_tnd       numeric not null default 0
);
create index if not exists stock_lignes_mouvement_idx on stock_lignes(mouvement_id, categorie, ordre);

-- Plusieurs factures d'achat pour une vente : chaque achat de plus est un mouvement (achat seul) rattaché au lot. Le suivi
-- fournisseur, les règlements, la banque et Apurement continuent de le lire comme un achat ordinaire. Ajout seulement.
alter table stock_mouvements add column if not exists lot_id uuid references stock_mouvements(id) on delete set null;
create index if not exists stock_mouvements_lot_idx on stock_mouvements(lot_id) where lot_id is not null;

-- Migration ponctuelle et idempotente : reprend, pour les mouvements déjà
-- saisis avant l'introduction de stock_lignes, les anciennes colonnes
-- scalaires achat_*/vente_* de stock_mouvements en une ligne stock_lignes —
-- jamais réexécutée pour un mouvement qui a déjà au moins une ligne de
-- cette catégorie (where not exists), donc sûre à rejouer à chaque
-- déploiement sans dupliquer quoi que ce soit.
insert into stock_lignes (mouvement_id, categorie, ordre, designation, quantite, prix_unitaire, montant_devise, montant_tnd)
select m.id, 'achat', 0, m.nature_marchandise, m.achat_quantite, m.achat_pu, m.achat_montant_devise, m.achat_montant_tnd
from stock_mouvements m
where (m.achat_quantite <> 0 or m.achat_montant_devise <> 0 or m.achat_montant_tnd <> 0
       or m.achat_num_facture <> '' or m.fournisseur <> '' or m.achat_doc_data_url is not null)
  and not exists (select 1 from stock_lignes l where l.mouvement_id = m.id and l.categorie = 'achat');

insert into stock_lignes (mouvement_id, categorie, ordre, designation, quantite, prix_unitaire, montant_devise, montant_tnd)
select m.id, 'vente', 0, m.nature_marchandise, m.vente_quantite, m.vente_pu, m.vente_montant_devise, m.vente_montant_tnd
from stock_mouvements m
where (m.vente_quantite <> 0 or m.vente_montant_devise <> 0 or m.vente_montant_tnd <> 0
       or m.vente_num_facture <> '' or m.client <> '' or m.vente_doc_data_url is not null)
  and not exists (select 1 from stock_lignes l where l.mouvement_id = m.id and l.categorie = 'vente');

-- Notifications in-app : un enregistrement par destinataire.
-- user_key = 'admin' pour le responsable du cabinet, sinon l'uuid de l'employé.
create table if not exists notifications (
  id       uuid primary key default gen_random_uuid(),
  user_key text not null,
  type     text not null,
  titre    text not null,
  corps    text not null default '',
  lien     text not null default '/taches',
  lu       boolean not null default false,
  cree_le  timestamptz not null default now()
);

-- Tâches : travail confié par l'admin à un collaborateur, rattaché à une société.
-- Backlog permanent ; statut a_faire | en_cours | termine.
create table if not exists taches (
  id          uuid primary key default gen_random_uuid(),
  titre       text not null,
  description text not null default '',
  societe_id  uuid not null references societes(id) on delete cascade,
  assigne_id  uuid references employes(id) on delete set null,
  statut      text not null default 'a_faire',
  cree_par    text not null default '',
  cree_le     timestamptz not null default now(),
  maj_le      timestamptz not null default now(),
  termine_le  timestamptz
);

-- États financiers : balance comptable par société/exercice, reclassée par
-- code AFFECTAT (grille de reclassement) — étape 1 du module, alimente plus
-- tard le Bilan/CPC (pas encore construit).
create table if not exists balances (
  id         uuid primary key default gen_random_uuid(),
  societe_id uuid not null references societes(id) on delete cascade,
  exercice   text not null default '',
  note       text not null default '',
  cree_le    timestamptz not null default now(),
  maj_le     timestamptz not null default now(),
  unique (societe_id, exercice)
);

create table if not exists balance_lignes (
  id         uuid primary key default gen_random_uuid(),
  balance_id uuid not null references balances(id) on delete cascade,
  ordre      int not null default 0,
  compte     text not null default '',
  libelle    text not null default '',
  debit      numeric not null default 0,
  credit     numeric not null default 0,
  -- Code de reclassement (ex. CP01, AC03, CH02, PR01) — case vide tant que
  -- non assigné ; solde = debit - credit, calculé à la volée (pas stocké).
  affectat   text not null default ''
);

-- Grille de reclassement — référentiel unique partagé par tout le cabinet
-- (pas par société). Les codes existants, pour l'écran d'admin.
create table if not exists grille_affectat_codes (
  code    text primary key,
  libelle text not null default '',
  -- Destination dans le Bilan/Etat de résultat (étape 2) — clé fixe définie
  -- côté frontend (src/lib/etatsFinanciers/postes.ts), vide tant que non
  -- assignée. Plusieurs codes peuvent pointer vers le même poste.
  poste   text not null default '',
  cree_le timestamptz not null default now(),
  maj_le  timestamptz not null default now()
);
alter table grille_affectat_codes add column if not exists poste text not null default '';

-- Mapping appris : dernière association compte -> code AFFECTAT validée par
-- un comptable, réutilisée pour pré-remplir les futurs imports (toutes
-- sociétés confondues — un même plan comptable revient d'un exercice à
-- l'autre).
create table if not exists grille_comptes (
  compte         text primary key,
  affectat_code  text not null default '',
  libelle_compte text not null default '',
  cree_le        timestamptz not null default now(),
  maj_le         timestamptz not null default now()
);

-- Override par société du mapping compte -> code AFFECTAT ci-dessus : un
-- même numéro de compte peut avoir un sens différent chez deux clients (une
-- fois improbable pour la numérotation standard SCE, mais réel dès qu'un
-- comptable corrige un cas particulier) — cette table est consultée EN
-- PRIORITÉ sur grille_comptes pour la société concernée, sans jamais
-- modifier le mapping cabinet-wide des autres dossiers. Voir la case à
-- cocher « appliquer seulement à ce dossier » dans l'import de balance.
create table if not exists grille_comptes_societe (
  societe_id     uuid not null references societes(id) on delete cascade,
  compte         text not null,
  affectat_code  text not null default '',
  libelle_compte text not null default '',
  cree_le        timestamptz not null default now(),
  maj_le         timestamptz not null default now(),
  primary key (societe_id, compte)
);

-- Ajouts idempotents sur bases existantes
alter table noeuds   add column if not exists cree_le date not null default current_date;
alter table app_meta add column if not exists last_login timestamptz;
alter table employes add column if not exists last_login timestamptz;
-- Rôle du compte : collaborateur (équipe interne) ou societe_employe (employé d'une société cliente)
alter table employes add column if not exists role text not null default 'collaborateur';
alter table employes add column if not exists societe_id uuid references societes(id) on delete cascade;
-- Force un changement de mot de passe à la prochaine connexion — mis à
-- true à la création d'un compte et à chaque réinitialisation par l'admin/
-- le responsable des collaborateurs ; false par défaut pour les comptes
-- déjà actifs avant cette colonne (jamais interrompus rétroactivement).
alter table employes add column if not exists doit_changer_mdp boolean not null default false;
-- Délégué de société : employé de société (role = 'societe_employe') placé
-- sous le responsable de sa société — mêmes modules, reçoit ses tâches.
alter table employes add column if not exists delegue boolean not null default false;
-- Tâches données par un responsable de société à ses délégués ('societe'),
-- en plus de celles du cabinet ; module = module concerné (facultatif).
alter table taches add column if not exists origine text not null default 'cabinet';
alter table taches add column if not exists module text;
-- Planification Gantt facultative : aucune date n'est déduite de cree_le/maj_le.
alter table taches add column if not exists debut_prevu date;
alter table taches add column if not exists fin_prevue date;
-- Heure du premier « Commencer » : avec termine_le, le temps passé sur la tâche (effacée par « Remettre à faire »).
alter table taches add column if not exists commence_le timestamptz;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'taches_planification_check' and conrelid = 'taches'::regclass) then
    alter table taches add constraint taches_planification_check check (
      (debut_prevu is null and fin_prevue is null) or
      (debut_prevu is not null and fin_prevue is not null and fin_prevue >= debut_prevu)
    );
  end if;
end $$;
alter table collectes add column if not exists recap_statut text not null default 'none';
alter table collectes add column if not exists echeance date;
alter table collectes add column if not exists derniere_relance_le timestamptz;
alter table collectes add column if not exists relance_cadence_jours int not null default 3;
alter table collectes add column if not exists rappel_avant_envoye boolean not null default false;
alter table journal add column if not exists entity_id uuid;

create index if not exists noeuds_parent_idx on noeuds(parent_id);
alter table noeuds add column if not exists cabinet_only boolean not null default false;
create index if not exists noeuds_societe_idx on noeuds(societe_id);
create index if not exists messages_conv_idx on messages(conversation_id);
create index if not exists journal_at_idx on journal(at desc);
create index if not exists taches_societe_idx on taches(societe_id);
create index if not exists taches_assigne_idx on taches(assigne_id);
create index if not exists taches_statut_idx on taches(statut);
create index if not exists notifications_user_idx on notifications(user_key, cree_le desc);
create index if not exists collectes_societe_idx on collectes(societe_id);
create index if not exists collecte_sections_idx on collecte_sections(collecte_id);
create index if not exists collecte_lignes_idx on collecte_lignes(collecte_id, onglet, ordre);
create index if not exists collecte_notes_idx on collecte_notes(collecte_id);
create index if not exists collecte_fichiers_idx on collecte_fichiers(collecte_id);
create index if not exists journal_entity_idx on journal(entity, entity_id);
create index if not exists bordereaux_type_idx on bordereaux(type, date_operation desc);
create index if not exists bordereau_lignes_idx on bordereau_lignes(bordereau_id, ordre);
create index if not exists stock_mouvements_societe_idx on stock_mouvements(societe_id, ordre);
create index if not exists employes_role_idx on employes(role);
create index if not exists employes_societe_idx on employes(societe_id);
create index if not exists balances_societe_idx on balances(societe_id);
create index if not exists balance_lignes_idx on balance_lignes(balance_id, ordre);

-- Grille de reclassement — référentiel AFFECTAT du cabinet, aligné le 22/12/2026 sur le modèle d'états financiers du cabinet
-- (actif AC01-AC15, capitaux propres CP01-CP05, passifs P01-P06, résultat PR01-CH20 ; CH12 et CH13 gardés en plus).
-- N'écrase jamais une valeur déjà là : un comptable qui a déjà réassigné un code garde sa main (sauf la migration ponctuelle ci-dessous).
insert into grille_affectat_codes (code, libelle, poste) values
  ('AC01', 'Immobilisations incorporelles', 'actif.immo_incorp_brut'),
  ('AC02', 'Amortissements des immobilisations incorporelles', 'actif.immo_incorp_amort'),
  ('AC03', 'Immobilisations corporelles', 'actif.immo_corp_brut'),
  ('AC04', 'Amortissements des immobilisations corporelles', 'actif.immo_corp_amort'),
  ('AC05', 'Immobilisations financières', 'actif.immo_fin'),
  ('AC06', 'Provisions sur immobilisations financières', 'actif.immo_fin_provisions'),
  ('AC07', 'Autres actifs non courants', 'actif.autres_non_courants'),
  ('AC08', 'Stocks', 'actif.stocks'),
  ('AC09', 'Provisions sur stocks', 'actif.stocks_provisions'),
  ('AC10', 'Clients et comptes rattachés', 'actif.clients'),
  ('AC11', 'Provisions sur clients', 'actif.clients_provisions'),
  ('AC12', 'Autres actifs courants', 'actif.autres_courants'),
  ('AC13', 'Provisions sur autres actifs courants', 'actif.autres_courants_provisions'),
  ('AC14', 'Placements et autres actifs financiers', 'actif.placements'),
  ('AC15', 'Liquidités et équivalents de liquidités', 'actif.liquidites'),
  ('CP01', 'Capital social', 'passif.capital_social'),
  ('CP02', 'Réserve légale', 'passif.reserve_legale'),
  ('CP03', 'Réserve facultative', 'passif.reserve_facultative'),
  ('CP04', 'Résultats reportés', 'passif.resultat_reporte'),
  ('CP05', 'Modifications comptables', 'passif.modifications_comptables'),
  ('P01', 'Emprunts', 'passif.emprunts'),
  ('P02', 'Autres passifs financiers', 'passif.autres_passifs_financiers'),
  ('P03', 'Provisions', 'passif.provisions'),
  ('P04', 'Fournisseurs et comptes rattachés', 'passif.fournisseurs'),
  ('P05', 'Autres passifs courants', 'passif.autres_passifs_courants'),
  ('P06', 'Concours bancaires et autres passifs financiers', 'passif.concours_bancaires'),
  ('PR01', 'Revenus', 'cpc.ventes_marchandises'),
  ('PR02', 'Autres revenus', 'cpc.autres_produits_exploitation'),
  ('CHPR1', 'Variation des stocks de marchandises', 'cpc.achats_marchandises'),
  ('CH01', 'Achats d''approvisionnements consommés', 'cpc.achats_approvisionnements'),
  ('CH02', 'Achats de marchandises consommés', 'cpc.achats_marchandises'),
  ('CH03', 'Charges de personnel', 'cpc.charges_personnel'),
  ('CH04', 'Dotations aux amortissements et aux résorptions', 'cpc.dotations_amortissements'),
  ('CH44', 'Dotations aux provisions', 'cpc.dotations_provisions'),
  ('CH05', 'Autres charges d''exploitation', 'cpc.autres_charges_exploitation'),
  ('CH06', 'Charges financières nettes', 'cpc.charges_financieres'),
  ('CH66', 'Résultat de change', 'cpc.charges_financieres'),
  ('CH07', 'Produits des placements', 'cpc.produits_financiers'),
  ('CH08', 'Autres gains ordinaires', 'cpc.autres_produits_ordinaires'),
  ('CH09', 'Autres pertes ordinaires', 'cpc.autres_charges_ordinaires'),
  ('CH10', 'Impôt sur les sociétés', 'cpc.impot_societes'),
  ('CH11', 'Contribution sociale de solidarité', 'cpc.impot_societes'),
  ('CH20', 'Effets des modifications comptables net d''impôt', 'cpc.effet_modifications_comptables'),
  ('CH12', 'Impôts et taxes', 'cpc.impots_taxes'),
  ('CH13', 'Dotations aux provisions', 'cpc.dotations_provisions')
on conflict (code) do update set
  poste   = case when grille_affectat_codes.poste = '' then excluded.poste else grille_affectat_codes.poste end,
  libelle = case when grille_affectat_codes.libelle = '' then excluded.libelle else grille_affectat_codes.libelle end;

-- Migration ponctuelle (décision du 22/12/2026, grille alignée sur le modèle d'états financiers) : jouée une seule fois grâce à la
-- ligne de ef_migrations. Cinq codes changent de sens ; les lignes de balance et les comptes appris qui les portaient avec l'ANCIEN
-- sens sont reclassés d'après la classe du compte, pour que chaque montant reste dans la même rubrique des états :
--   AC02 sur 25-27 (immobilisations financières) -> AC05      P06 sur 16 (emprunts)                      -> P01
--   CH06 sur 64 (cotisations des dirigeants)      -> CH03      CH07 sur la classe 6 (charges financières) -> CH06
-- (CH06 avant CH07 : une charge financière déjà codée CH06 au nouveau sens, sur 65, n'est pas touchée.) CH44 passe de « reprises »
-- à « dotations aux provisions », où le modèle nette aussi les reprises (78) : rien à reclasser. Puis la grille prend les rubriques
-- et libellés du modèle, cette fois en écrasant.
create table if not exists ef_migrations (cle text primary key, faite_le timestamptz not null default now());
do $$
declare
  t text;
  col text;
begin
  if not exists (select 1 from ef_migrations where cle = 'grille_affectat_modele') then
    foreach t in array array['balance_lignes', 'grille_comptes', 'grille_comptes_societe'] loop
      col := case t when 'balance_lignes' then 'affectat' else 'affectat_code' end;
      execute format('update %I set %I = %L where %I = %L and left(compte, 2) in (%L, %L, %L)', t, col, 'AC05', col, 'AC02', '25', '26', '27');
      execute format('update %I set %I = %L where %I = %L and left(compte, 2) = %L', t, col, 'P01', col, 'P06', '16');
      execute format('update %I set %I = %L where %I = %L and left(compte, 2) = %L', t, col, 'CH03', col, 'CH06', '64');
      execute format('update %I set %I = %L where %I = %L and left(compte, 1) = %L', t, col, 'CH06', col, 'CH07', '6');
    end loop;
    insert into grille_affectat_codes (code, libelle, poste) values
    ('AC01', 'Immobilisations incorporelles', 'actif.immo_incorp_brut'),
    ('AC02', 'Amortissements des immobilisations incorporelles', 'actif.immo_incorp_amort'),
    ('AC03', 'Immobilisations corporelles', 'actif.immo_corp_brut'),
    ('AC04', 'Amortissements des immobilisations corporelles', 'actif.immo_corp_amort'),
    ('AC05', 'Immobilisations financières', 'actif.immo_fin'),
    ('AC06', 'Provisions sur immobilisations financières', 'actif.immo_fin_provisions'),
    ('AC07', 'Autres actifs non courants', 'actif.autres_non_courants'),
    ('AC08', 'Stocks', 'actif.stocks'),
    ('AC09', 'Provisions sur stocks', 'actif.stocks_provisions'),
    ('AC10', 'Clients et comptes rattachés', 'actif.clients'),
    ('AC11', 'Provisions sur clients', 'actif.clients_provisions'),
    ('AC12', 'Autres actifs courants', 'actif.autres_courants'),
    ('AC13', 'Provisions sur autres actifs courants', 'actif.autres_courants_provisions'),
    ('AC14', 'Placements et autres actifs financiers', 'actif.placements'),
    ('AC15', 'Liquidités et équivalents de liquidités', 'actif.liquidites'),
    ('CP01', 'Capital social', 'passif.capital_social'),
    ('CP02', 'Réserve légale', 'passif.reserve_legale'),
    ('CP03', 'Réserve facultative', 'passif.reserve_facultative'),
    ('CP04', 'Résultats reportés', 'passif.resultat_reporte'),
    ('CP05', 'Modifications comptables', 'passif.modifications_comptables'),
    ('P01', 'Emprunts', 'passif.emprunts'),
    ('P02', 'Autres passifs financiers', 'passif.autres_passifs_financiers'),
    ('P03', 'Provisions', 'passif.provisions'),
    ('P04', 'Fournisseurs et comptes rattachés', 'passif.fournisseurs'),
    ('P05', 'Autres passifs courants', 'passif.autres_passifs_courants'),
    ('P06', 'Concours bancaires et autres passifs financiers', 'passif.concours_bancaires'),
    ('PR01', 'Revenus', 'cpc.ventes_marchandises'),
    ('PR02', 'Autres revenus', 'cpc.autres_produits_exploitation'),
    ('CHPR1', 'Variation des stocks de marchandises', 'cpc.achats_marchandises'),
    ('CH01', 'Achats d''approvisionnements consommés', 'cpc.achats_approvisionnements'),
    ('CH02', 'Achats de marchandises consommés', 'cpc.achats_marchandises'),
    ('CH03', 'Charges de personnel', 'cpc.charges_personnel'),
    ('CH04', 'Dotations aux amortissements et aux résorptions', 'cpc.dotations_amortissements'),
    ('CH44', 'Dotations aux provisions', 'cpc.dotations_provisions'),
    ('CH05', 'Autres charges d''exploitation', 'cpc.autres_charges_exploitation'),
    ('CH06', 'Charges financières nettes', 'cpc.charges_financieres'),
    ('CH66', 'Résultat de change', 'cpc.charges_financieres'),
    ('CH07', 'Produits des placements', 'cpc.produits_financiers'),
    ('CH08', 'Autres gains ordinaires', 'cpc.autres_produits_ordinaires'),
    ('CH09', 'Autres pertes ordinaires', 'cpc.autres_charges_ordinaires'),
    ('CH10', 'Impôt sur les sociétés', 'cpc.impot_societes'),
    ('CH11', 'Contribution sociale de solidarité', 'cpc.impot_societes'),
    ('CH20', 'Effets des modifications comptables net d''impôt', 'cpc.effet_modifications_comptables'),
    ('CH12', 'Impôts et taxes', 'cpc.impots_taxes'),
    ('CH13', 'Dotations aux provisions', 'cpc.dotations_provisions')
    on conflict (code) do update set poste = excluded.poste, libelle = excluded.libelle, maj_le = now();
    insert into ef_migrations (cle) values ('grille_affectat_modele');
  end if;
end $$;

-- États financiers, étape 3 : mouvements non déductibles de la seule balance
-- (le solde de fin d'exercice ne dit rien des acquisitions/cessions ni des
-- emprunts contractés/remboursés dans l'année) — saisie manuelle dédiée,
-- une ligne par société/exercice/masse.
create table if not exists immo_mouvements (
  id            uuid primary key default gen_random_uuid(),
  societe_id    uuid not null references societes(id) on delete cascade,
  exercice      text not null default '',
  masse         text not null check (masse in ('incorporelles', 'corporelles', 'financieres')),
  acquisitions  numeric not null default 0,
  cessions      numeric not null default 0,
  dotations     numeric not null default 0,
  reprises      numeric not null default 0,
  maj_le        timestamptz not null default now(),
  unique (societe_id, exercice, masse)
);

create table if not exists financement_mouvements (
  id                        uuid primary key default gen_random_uuid(),
  societe_id                uuid not null references societes(id) on delete cascade,
  exercice                  text not null default '',
  emprunts_contractes       numeric not null default 0,
  emprunts_rembourses       numeric not null default 0,
  dividendes_distribues     numeric not null default 0,
  capital_numeraire         numeric not null default 0,
  -- Ajustement d'exploitation du Flux (méthode indirecte) : intérêts sur
  -- placements courus et non échus — ne peut pas être déduit de la balance
  -- (pas de sous-compte dédié), saisi manuellement comme les autres
  -- mouvements de cette table.
  interets_courus_non_echus numeric not null default 0,
  maj_le                    timestamptz not null default now(),
  unique (societe_id, exercice)
);
alter table financement_mouvements add column if not exists interets_courus_non_echus numeric not null default 0;

-- TDRF : réintégrations/déductions fiscales, saisie libre (jugement
-- professionnel propre à chaque exercice, rien de tout ça n'est dans la
-- balance).
create table if not exists tdrf_lignes (
  id         uuid primary key default gen_random_uuid(),
  societe_id uuid not null references societes(id) on delete cascade,
  exercice   text not null default '',
  ordre      int not null default 0,
  kind       text not null check (kind in ('reintegration', 'deduction')),
  libelle    text not null default '',
  montant    numeric not null default 0,
  maj_le     timestamptz not null default now()
);

-- TDRF (suite) : paramètres du calcul de l'impôt (Annexe n°2, note commune
-- n°26/2016) — CA, taux, plancher, CSS, acomptes : rien de tout ça n'est
-- dans la balance, saisie manuelle par société/exercice comme les autres
-- tables ci-dessus. Taux par défaut = régime commun tunisien (IS 20 %,
-- minimum d'impôt 0,2 % du CA local, plancher 500 DT), modifiables au cas
-- par cas (régimes particuliers, changements de loi de finances d'une année
-- à l'autre). CA scindé local/export et taux IS séparé pour l'export : les
-- sociétés partiellement exportatrices bénéficient d'un taux réduit sur
-- leurs bénéfices (régime commun ~15 %) et d'un taux encore plus favorable
-- sur la part export (~10 %), et le minimum d'impôt ne porte que sur le CA
-- local (la part export en est exclue) — tout reste modifiable par
-- l'expert-comptable, ces pourcentages ne sont que des valeurs de départ.
create table if not exists tdrf_parametres (
  id                      uuid primary key default gen_random_uuid(),
  societe_id              uuid not null references societes(id) on delete cascade,
  exercice                text not null default '',
  chiffre_affaires_local  numeric not null default 0,
  chiffre_affaires_export numeric not null default 0,
  taux_imposition         numeric not null default 0.20,
  taux_export             numeric not null default 0.20,
  taux_minimum            numeric not null default 0.002,
  plancher_minimum        numeric not null default 500,
  contribution_sociale    numeric not null default 0,
  excedents_acomptes      numeric not null default 0,
  maj_le                  timestamptz not null default now(),
  unique (societe_id, exercice)
);
-- Rétabli au passage à la répartition local/export : sur une base créée
-- avant ce changement, la table porte encore l'ancienne colonne
-- "chiffre_affaires" (jamais renommée — seul chiffre_affaires_export avait
-- reçu un ALTER ADD COLUMN). Renomme une fois, sans effet sur une base déjà
-- à jour ou créée après le changement (les deux exists ci-dessous sont
-- alors déjà dans l'état voulu).
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_name = 'tdrf_parametres' and column_name = 'chiffre_affaires'
  ) and not exists (
    select 1 from information_schema.columns
    where table_name = 'tdrf_parametres' and column_name = 'chiffre_affaires_local'
  ) then
    alter table tdrf_parametres rename column chiffre_affaires to chiffre_affaires_local;
  end if;
end $$;
alter table tdrf_parametres add column if not exists chiffre_affaires_local numeric not null default 0;
alter table tdrf_parametres add column if not exists chiffre_affaires_export numeric not null default 0;
alter table tdrf_parametres add column if not exists taux_export numeric not null default 0.20;

-- TDRF détaillé (Annexe n°2 à la note commune n°26/2016) — champs nommés
-- correspondant exactement aux lignes standard du formulaire officiel
-- (au lieu de tdrf_lignes en texte libre, gardé en plus pour tout ce que
-- le formulaire ne prévoit pas). Voir src/lib/etatsFinanciers/tdrf.ts pour
-- l'enchaînement des soldes (codes B/P) et les plafonds (provisions 50%,
-- moins-value 5%).
-- Réintégrations — charges non déductibles (1.10 à 1.19)
alter table tdrf_parametres add column if not exists pertes_change_non_realisees numeric not null default 0;
alter table tdrf_parametres add column if not exists gains_change_non_realises_anterieurs numeric not null default 0;
alter table tdrf_parametres add column if not exists remunerations_excedentaires_titres numeric not null default 0;
alter table tdrf_parametres add column if not exists charges_especes_5000 numeric not null default 0;
alter table tdrf_parametres add column if not exists moins_value_cession_titres_opcvm numeric not null default 0;
alter table tdrf_parametres add column if not exists impots_directs_lieu_autrui numeric not null default 0;
alter table tdrf_parametres add column if not exists taxe_voyage numeric not null default 0;
alter table tdrf_parametres add column if not exists transactions_amendes_penalites numeric not null default 0;
alter table tdrf_parametres add column if not exists depenses_essaimage numeric not null default 0;
alter table tdrf_parametres add column if not exists factures_non_parvenues numeric not null default 0;
-- Réintégrations — amortissements (2.1) et provisions (3.1/3.2)
alter table tdrf_parametres add column if not exists amortissements_biens_reevalues numeric not null default 0;
alter table tdrf_parametres add column if not exists provisions_non_deductibles numeric not null default 0;
alter table tdrf_parametres add column if not exists provisions_creances_douteuses_reintegrees numeric not null default 0;
-- Déductions — cascade (chaque "code B/P" est recalculé, jamais stocké)
alter table tdrf_parametres add column if not exists produits_etranger numeric not null default 0;
alter table tdrf_parametres add column if not exists provisions_creances_douteuses numeric not null default 0;
alter table tdrf_parametres add column if not exists provisions_deprec_stocks_vente numeric not null default 0;
alter table tdrf_parametres add column if not exists provisions_deprec_actions_cotees numeric not null default 0;
alter table tdrf_parametres add column if not exists provisions_non_exigibilite_engagements numeric not null default 0;
alter table tdrf_parametres add column if not exists moins_value_levee_option numeric not null default 0;
alter table tdrf_parametres add column if not exists reintegration_amortissements_exercice numeric not null default 0;
alter table tdrf_parametres add column if not exists deduction_deficits_reportes numeric not null default 0;
alter table tdrf_parametres add column if not exists deduction_amortissements_exercice numeric not null default 0;
alter table tdrf_parametres add column if not exists deduction_amortissements_differes numeric not null default 0;
alter table tdrf_parametres add column if not exists interets_depots_titres_devises numeric not null default 0;
-- Contribution sociale de solidarité — impôts à payer
alter table tdrf_parametres add column if not exists excedents_anterieurs numeric not null default 0;
alter table tdrf_parametres add column if not exists acomptes_provisionnels_payes numeric not null default 0;
alter table tdrf_parametres add column if not exists retenue_a_la_source numeric not null default 0;
alter table tdrf_parametres add column if not exists avance_irpp_import numeric not null default 0;

create index if not exists immo_mouvements_societe_idx on immo_mouvements(societe_id, exercice);
create index if not exists financement_mouvements_societe_idx on financement_mouvements(societe_id, exercice);
create index if not exists tdrf_lignes_societe_idx on tdrf_lignes(societe_id, exercice, ordre);
create index if not exists tdrf_parametres_societe_idx on tdrf_parametres(societe_id, exercice);

-- Notes aux états financiers (étape 4).
-- Le texte des principes comptables (sections "Présentation des états
-- financiers" / "Respect des normes" / "Bases de mesure") est quasi
-- identique d'un client à l'autre : un modèle unique cabinet, avec des
-- jetons {{SOCIETE}}/{{EXERCICE}}/{{DATE_CLOTURE}} substitués à l'affichage,
-- surchargeable par société/exercice si un client a une particularité.
create table if not exists notes_modele (
  id      text primary key default 'default',
  texte   text not null default '',
  maj_le  timestamptz not null default now()
);

-- Fiche société : infos statutaires, objet social, structure du capital —
-- changent rarement, réutilisées chaque exercice (l'évolution du capital
-- est déjà suivie via financement_mouvements.capital_numeraire).
create table if not exists fiche_societe (
  societe_id       uuid primary key references societes(id) on delete cascade,
  forme_juridique  text not null default '',
  statut_fiscal    text not null default '',
  date_creation    date,
  capital_initial  numeric not null default 0,
  parts_initiales  int not null default 0,
  valeur_nominale  numeric not null default 0,
  -- objet_social: [{ titre, texte }] ; associes: [{ nom, valeurParts, parts }]
  objet_social     jsonb not null default '[]',
  associes         jsonb not null default '[]',
  maj_le           timestamptz not null default now()
);

-- Notes par société/exercice : surcharge éventuelle du modèle de texte +
-- blocs narratifs libres (faits marquants, régularisation intergroupe,
-- restructuration financière...) propres à cet exercice.
create table if not exists notes_exercice (
  societe_id      uuid not null references societes(id) on delete cascade,
  exercice        text not null default '',
  texte_override  text not null default '',
  -- blocs_libres: [{ titre, texte }]
  blocs_libres    jsonb not null default '[]',
  maj_le          timestamptz not null default now(),
  primary key (societe_id, exercice)
);

create index if not exists notes_exercice_societe_idx on notes_exercice(societe_id);

insert into notes_modele (id, texte) values ('default',
'Les états financiers de la Sté {{SOCIETE}} arrêtés au {{DATE_CLOTURE}} par la gérance sont établis en respect des caractéristiques qualitatives que doivent revêtir l''information financière, conformément aux dispositions de la norme générale NCT 1.

Caractéristiques qualitatives de l''information : L''information financière élaborée doit ainsi garantir :

L''Intelligibilité : Une présentation claire pour l''ensemble des utilisateurs (associés, banques, administration fiscale).

La Pertinence : Des données utiles à la prise de décision économique, tenant compte du seuil de signification.

La Fiabilité : Une image fidèle de la situation patrimoniale, neutre, vérifiable et exempte d''erreurs significatives.

La Comparabilité : Une permanence stricte des méthodes permettant la comparaison avec les exercices précédents.

Unité monétaire : La comptabilité est tenue et les états financiers sont présentés en Dinar Tunisien (TND).

État de résultat : La méthode retenue pour la présentation de l''état de résultat est la méthode autorisée par le modèle de référence tunisien, classant les charges par nature (par opposition par destination, selon l''option retenue par l''entité).

État de flux de trésorerie : Il est élaboré selon la méthode indirecte, à partir du résultat net de l''exercice retraité des éléments sans incidence sur la trésorerie et de la variation du besoin en fonds de roulement, ventilé entre les activités d''exploitation, d''investissement et de financement.

II- RESPECT DES NORMES COMPTABLES TUNISIENNES

Les états financiers de la Sté {{SOCIETE}} arrêtés au {{DATE_CLOTURE}} sont établis et présentés en respect des prescriptions des Normes Comptables Tunisiennes (NCT), issues du décret n° 96-2459 du 30/12/1996.

Déclaration de conformité : La gérance atteste qu''aucune divergence significative n''existe par rapport aux normes comptables tunisiennes et aux principes comptables retenus pour l''élaboration de ces états financiers.

Traitement des divergences : L''absence de divergence significative confirme qu''aucune dérogation aux règles du référentiel comptable national n''a été nécessaire pour présenter l''image fidèle de la situation financière et du patrimoine de la société à la date de clôture.

III- BASES DE MESURE ET PRINCIPES COMPTABLES

Les principes et méthodes comptables retenus pour l''arrêté des comptes de l''exercice {{EXERCICE}} sont ceux préconisés par les normes comptables généralement admises en Tunisie et conformément aux dispositions de la loi n° 96-112 du 30/12/1996 relative au système comptable des entreprises.

L''application de ce cadre légal repose sur le respect rigoureux des conventions comptables de base ci-après :

Convention de la continuité d''exploitation : Les états financiers ont été préparés sur l''hypothèse que la société poursuivra ses activités dans un avenir prévisible, excluant toute évaluation sur la base de valeurs de liquidation forcée.

Convention de l''indépendance des exercices (Spécialisation) : Les transactions, produits et charges sont rattachés à l''exercice de leur survenance, indépendamment de la date de leur encaissement ou de leur décaissement effectif.

Convention de coût historique : Les éléments d''actif et de passif sont maintenus en comptabilité à leur coût d''origine exprimé en TND, sauf réévaluation non autorisée par la réglementation fiscale en vigueur.

Convention de prudence : Les appréciations dans un environnement d''incertitude sont opérées. Les charges probables constatées au {{DATE_CLOTURE}} sont provisionnées, tandis que les produits ne sont enregistrés que s''ils sont définitivement acquis à la clôture.'
) on conflict (id) do nothing;

-- Correction ponctuelle et idempotente : la première version du modèle
-- (ci-dessus) décrivait à tort la méthode directe pour le Flux de
-- trésorerie ; le document réel du cabinet utilise la méthode indirecte.
-- Ne touche jamais un texte déjà personnalisé par le cabinet (le filtre
-- "like" ne matche plus une fois corrigé ou réécrit).
update notes_modele
set texte = replace(
      texte,
      'État de flux de trésorerie : Il est élaboré selon la méthode directe (modèle de référence) du système comptable tunisien. Cet état fournit une information transparente sur les principales catégories de rentrées et de sorties de fonds brutes, ventilées entre les activités d''exploitation, d''investissement et de financement.',
      'État de flux de trésorerie : Il est élaboré selon la méthode indirecte, à partir du résultat net de l''exercice retraité des éléments sans incidence sur la trésorerie et de la variation du besoin en fonds de roulement, ventilé entre les activités d''exploitation, d''investissement et de financement.'
    ),
    maj_le = now()
where id = 'default' and texte like '%méthode directe (modèle de référence)%';

-- Registre d'immobilisations (étape 5) : chaque bien est saisi une fois
-- (date, coût, taux) et l'amortissement de chaque exercice se calcule
-- automatiquement (prorata temporis, linéaire) — remplace la saisie
-- manuelle des totaux d'acquisitions/cessions/dotations dans
-- immo_mouvements pour les masses corporelles/incorporelles (financières
-- reste en saisie manuelle, pas concernée par ce registre).
create table if not exists immo_categories (
  id      uuid primary key default gen_random_uuid(),
  nom     text not null,
  taux    numeric not null default 0,
  masse   text not null check (masse in ('incorporelle', 'corporelle')),
  cree_le timestamptz not null default now(),
  maj_le  timestamptz not null default now()
);

create table if not exists immo_biens (
  id                uuid primary key default gen_random_uuid(),
  societe_id        uuid not null references societes(id) on delete cascade,
  categorie_id      uuid not null references immo_categories(id),
  libelle           text not null default '',
  date_acquisition  date not null,
  cout_acquisition  numeric not null default 0,
  -- Taux propre au bien, préRempli depuis la catégorie à la création mais
  -- modifiable individuellement (ex. un véhicule à 35% au lieu des 20%
  -- standards de sa catégorie).
  taux              numeric not null default 0,
  date_cession      date,
  valeur_cession    numeric not null default 0,
  cree_le           timestamptz not null default now(),
  maj_le            timestamptz not null default now()
);

create index if not exists immo_biens_societe_idx on immo_biens(societe_id);
create index if not exists immo_biens_categorie_idx on immo_biens(categorie_id);

-- Taux légaux — décret n°2008-492 du 25 février 2008 (JORT n°18, taux
-- maximum des amortissements linéaires, art. 12 bis du code de l'IRPP/IS).
insert into immo_categories (id, nom, taux, masse) values
  ('00000000-0000-0000-0000-000000000001', 'Logiciels', 33.33, 'incorporelle'),
  ('00000000-0000-0000-0000-000000000002', 'Installations générales, agencements et aménagements', 10, 'corporelle'),
  ('00000000-0000-0000-0000-000000000003', 'Matériel industriel et équipements', 15, 'corporelle'),
  ('00000000-0000-0000-0000-000000000004', 'Matériel de transport', 20, 'corporelle'),
  ('00000000-0000-0000-0000-000000000005', 'Équipements de bureau', 20, 'corporelle'),
  ('00000000-0000-0000-0000-000000000006', 'Immobilisations à statut juridique particulier', 10, 'corporelle'),
  -- Le décret regroupe "Equipements et logiciels informatiques" au même
  -- taux (IV.1.g) — le matériel informatique (corporel) manquait, il
  -- retombait par défaut sur Équipements de bureau (20%, faux).
  ('00000000-0000-0000-0000-000000000007', 'Matériel informatique', 33.33, 'corporelle'),
  -- Frais de constitution — quasi systématiques à la création d'une
  -- société, absents jusqu'ici (I. Frais préliminaires).
  ('00000000-0000-0000-0000-000000000008', 'Frais préliminaires', 100, 'incorporelle'),
  -- II. Brevets, marques de fabrique et frais de développement capitalisés
  ('00000000-0000-0000-0000-000000000009', 'Brevets, marques et frais de développement', 20, 'incorporelle')
on conflict (id) do nothing;

-- État client (honoraires) : compte courant du cabinet par société —
-- déclarations traitées (CNSS, acomptes provisionnels, IS, mensuelles...)
-- avec leurs honoraires, en face des règlements reçus du client. Le solde
-- (cumul des honoraires + montants de déclaration, moins les règlements) se
-- calcule côté application à partir de ces lignes, jamais stocké — voir
-- server/mappers.js (comme pour l'écart du module Stock).
create table if not exists honoraires_lignes (
  id                   uuid primary key default gen_random_uuid(),
  societe_id           uuid not null references societes(id) on delete cascade,
  ordre                int not null default 0,
  type                 text not null default 'mensuelle', -- mensuelle | trimestrielle | annuelle | acompte1 | acompte2 | acompte3 | autre
  nature               text not null default '', -- ex. "CNSS", "IS", "TVA"
  periode              text not null default '', -- ex. "Avril 2026", "T1 2026", "2025"
  libelle              text not null default '', -- affiché dans le tableau — auto-suggéré côté front, toujours éditable
  cnss                 text not null default '',
  num_quittance        text not null default '',
  montant_declaration  numeric not null default 0,
  honoraire            numeric not null default 0,
  reglement            numeric not null default 0,
  note                 text not null default '',
  cree_le              timestamptz not null default now(),
  maj_le               timestamptz not null default now()
);
create index if not exists honoraires_lignes_societe_idx on honoraires_lignes(societe_id, ordre);
-- Pièce jointe d'une ligne (quittance, déclaration scannée…) : contenu en
-- base64 dans piece_data_url, jamais renvoyé dans les listes — chargé à la
-- demande (GET /honoraires/:id/piece), comme les fichiers de Structuration.
alter table honoraires_lignes add column if not exists piece_nom text not null default '';
alter table honoraires_lignes add column if not exists piece_format text not null default '';
alter table honoraires_lignes add column if not exists piece_taille text not null default '';
alter table honoraires_lignes add column if not exists piece_data_url text;

-- Suivi client devise : ventes export d'une société vers SES propres
-- clients, en devise (ex. négoce ciment RUSPINA/CAM) — une fiche par
-- (société, client, exercice). Les factures peuvent être rattachées à un
-- lot de Lettre de Crédit (LC : quantité, prix rendu, rabais, incoterm) ;
-- lot_id nullable, une société sans négoce LC n'ouvre simplement aucun lot.
-- Le solde (ventes − charges/avoirs − règlements) se calcule côté
-- application à partir de suivi_devise_mouvements, jamais stocké — même
-- principe que honoraires_lignes ci-dessus.
create table if not exists suivi_devise (
  id         uuid primary key default gen_random_uuid(),
  societe_id uuid not null references societes(id) on delete cascade,
  client     text not null,
  exercice   text not null default '',
  devise     text not null default 'EUR',
  note       text not null default '',
  -- Report manuel de l'exercice précédent (ex. "Avoir 31/12/2022" côté
  -- Excel — GREEN LAND, HANACEM…) — inclus tel quel dans le solde, voir
  -- suiviDeviseFullDto. Jamais recalculé : c'est un report, pas une donnée
  -- dérivée d'autres lignes de cette fiche.
  solde_ouverture numeric not null default 0,
  cree_le    timestamptz not null default now(),
  maj_le     timestamptz not null default now(),
  -- Un même client peut acheter en EUR ET en USD la même année (ex. BRAHIM,
  -- deux blocs Total/Solde distincts côté Excel) : une fiche par devise, pas
  -- une fiche multi-devises.
  unique (societe_id, client, exercice, devise)
);

-- type : 'aucun' | 'charges_trans_av' | 'avoir' — régime du lot (bandeau
-- orange "LC 4000T PRIX RENDU -75,00 EUR" avec CHARGES TRANS+AV / AVOIR /
-- EX WORK selon la capture). 'aucun' (= EX WORK ou pas de régime) ne
-- produit aucun écart. valeur_reference selon type :
--   - charges_trans_av : prix de référence par tonne — écart facture =
--     qte_tonnes * (pu − valeur_reference), agrégé dans le solde ;
--   - avoir : total forfaitaire de référence du lot — écart facture =
--     montant_total − valeur_reference, agrégé ligne à ligne dans le solde.
create table if not exists suivi_devise_lots (
  id               uuid primary key default gen_random_uuid(),
  suivi_id         uuid not null references suivi_devise(id) on delete cascade,
  ordre            int not null default 0,
  libelle          text not null default '', -- ex. "LC 4000T"
  quantite_tonnes  numeric not null default 0,
  prix_rendu       numeric not null default 0,
  rabais           numeric not null default 0,
  incoterm         text not null default '', -- EX WORK, CIF, FOB…
  type             text not null default 'aucun',
  valeur_reference numeric not null default 0
);

create table if not exists suivi_devise_factures (
  id                  uuid primary key default gen_random_uuid(),
  suivi_id            uuid not null references suivi_devise(id) on delete cascade,
  lot_id              uuid references suivi_devise_lots(id) on delete set null,
  ordre               int not null default 0,
  n_facture           text not null default '',
  n_secondaire        text not null default '',
  date_facture        date,
  mode_paiement       text not null default '',
  designation_produit text not null default '',
  fournisseur         text not null default '',
  qte_tonnes          numeric not null default 0,
  pu                  numeric not null default 0,
  -- Éditable, pas forcément qte_tonnes * pu (cf. balance_lignes : le
  -- montant réel d'une facture peut différer d'un calcul mécanique).
  montant_total       numeric not null default 0,
  avoir_montant       numeric,
  avoir_date          date
);

-- Un seul journal pour charges transport / avoirs / règlements — comme
-- honoraires_lignes, différencié par `type` pour l'affichage seulement.
create table if not exists suivi_devise_mouvements (
  id       uuid primary key default gen_random_uuid(),
  suivi_id uuid not null references suivi_devise(id) on delete cascade,
  -- Nullable : un mouvement général (ex. un règlement global) n'est
  -- rattaché à aucun lot ; seuls ceux propres à un lot (voir captures
  -- "CHARGES TRANS+AV"/"AVOIR"/"EX WORK" par lot LC) le sont.
  lot_id   uuid references suivi_devise_lots(id) on delete set null,
  ordre    int not null default 0,
  type     text not null default 'reglement', -- charge_transport | avoir | reglement
  libelle  text not null default '',
  date     date,
  montant  numeric not null default 0
);

create index if not exists suivi_devise_societe_idx on suivi_devise(societe_id);
create index if not exists suivi_devise_lots_idx on suivi_devise_lots(suivi_id, ordre);
create index if not exists suivi_devise_factures_idx on suivi_devise_factures(suivi_id, ordre);
create index if not exists suivi_devise_mouvements_idx on suivi_devise_mouvements(suivi_id, ordre);

-- Colonnes ajoutées après la première version de ce module (solde
-- d'ouverture, régime de lot) — sans effet si la table vient d'être créée
-- ci-dessus avec ces colonnes déjà en place.
alter table suivi_devise add column if not exists solde_ouverture numeric not null default 0;
alter table suivi_devise_lots add column if not exists type text not null default 'aucun';
alter table suivi_devise_lots add column if not exists valeur_reference numeric not null default 0;

-- Facture reprise de la gestion de stock : la vente d'un mouvement de stock. Les champs issus du
-- stock (n°, date, produit, fournisseur, quantité, PU, montant) se lisent en direct sur le mouvement ;
-- le lot, le mode de paiement, le n° secondaire et l'avoir restent propres au suivi.
alter table suivi_devise_factures add column if not exists mouvement_stock_id uuid references stock_mouvements(id) on delete set null;
create unique index if not exists suivi_devise_factures_stock_idx on suivi_devise_factures(mouvement_stock_id) where mouvement_stock_id is not null;
-- Une fiche par devise (voir suivi_devise ci-dessus) : remplace l'ancienne
-- contrainte (societe_id, client, exercice) par une version qui inclut la
-- devise, pour une table déjà créée sans elle.
do $$
begin
  if exists (
    select 1 from pg_constraint where conname = 'suivi_devise_societe_id_client_exercice_key'
  ) then
    alter table suivi_devise drop constraint suivi_devise_societe_id_client_exercice_key;
  end if;
  if not exists (
    select 1 from pg_constraint where conname = 'suivi_devise_societe_id_client_exercice_devise_key'
  ) then
    alter table suivi_devise add constraint suivi_devise_societe_id_client_exercice_devise_key
      unique (societe_id, client, exercice, devise);
  end if;
end $$;

-- État de souche de chèques (modèle du cabinet : Banque, N° de chèque, Date
-- d'émission, Bénéficiaire, Motif, Montant + devise, Statut débité, Date de
-- débit) — par société, réservé à l'admin. Un chèque débité porte sa date de
-- débit ; le n° de chèque reste du texte (zéros de tête : « 0000001 »).
create table if not exists souche_cheques (
  id            uuid primary key default gen_random_uuid(),
  societe_id    uuid not null references societes(id) on delete cascade,
  ordre         int not null default 0,
  banque        text not null default '',
  n_cheque      text not null default '',
  date_emission date,
  beneficiaire  text not null default '',
  motif         text not null default '',
  montant       numeric not null default 0,
  devise        text not null default 'TND', -- TND | EUR | USD
  debite        boolean not null default false,
  date_debit    date,
  cree_le       timestamptz not null default now(),
  maj_le        timestamptz not null default now()
);
create index if not exists souche_cheques_societe_idx on souche_cheques(societe_id, ordre);
-- Envoi au cabinet depuis « Ma souche » : le chèque est recopié dans le tableau « souche de chèques » de la collecte du mois.
alter table souche_cheques add column if not exists envoyee_le        timestamptz;
alter table souche_cheques add column if not exists envoi_collecte_id uuid;
alter table souche_cheques add column if not exists envoi_ligne_id    uuid;

-- Facturation : factures d'honoraires émises par le cabinet à ses sociétés
-- clientes (comptable seul). Une facture émise n'est jamais supprimée (trou de
-- numérotation) : elle peut être annulée. Montants en TND, 3 décimales ; les
-- totaux (HT, TVA, net à payer) sont toujours calculés depuis les lignes.
create table if not exists factures (
  id            uuid primary key default gen_random_uuid(),
  societe_id    uuid not null references societes(id) on delete restrict,
  numero        text not null,
  date_emission date not null default current_date,
  echeance      date,
  tva_taux      numeric not null default 19,
  timbre        numeric not null default 1,
  statut        text not null default 'emise', -- emise | payee | annulee
  paye_le       date,
  signee_le     timestamptz,
  note          text not null default '',
  cree_le       timestamptz not null default now(),
  maj_le        timestamptz not null default now()
);
create unique index if not exists factures_numero_idx on factures(numero);
create index if not exists factures_societe_idx on factures(societe_id, date_emission desc);

create table if not exists facture_lignes (
  id          uuid primary key default gen_random_uuid(),
  facture_id  uuid not null references factures(id) on delete cascade,
  ordre       int not null default 0,
  description text not null default '',
  quantite    numeric not null default 1,
  montant_ht  numeric not null default 0
);
create index if not exists facture_lignes_idx on facture_lignes(facture_id, ordre);

-- Coordonnées du cabinet imprimées sur les factures (modifiables depuis Facturation).
alter table app_meta add column if not exists cabinet_adresse  text not null default '';
alter table app_meta add column if not exists cabinet_mf       text not null default '';
alter table app_meta add column if not exists cabinet_tel      text not null default '';
alter table app_meta add column if not exists cabinet_email    text not null default '';
alter table app_meta add column if not exists cabinet_rib      text not null default '';
alter table app_meta add column if not exists cabinet_mentions text not null default '';

-- Facture électronique (TEIF / El Fatoora) : identité structurée du cabinet (adresse découpée, raison sociale, registre de commerce)
-- et adresse structurée du client. Le matricule fiscal du client reste dans societes.tva, celui du cabinet dans app_meta.cabinet_mf.
alter table app_meta add column if not exists cabinet_nom         text not null default '';
alter table app_meta add column if not exists cabinet_rue         text not null default '';
alter table app_meta add column if not exists cabinet_ville       text not null default '';
alter table app_meta add column if not exists cabinet_code_postal text not null default '';
alter table app_meta add column if not exists cabinet_pays        text not null default 'TN';
alter table app_meta add column if not exists cabinet_rc          text not null default '';
alter table societes add column if not exists adresse_rue  text not null default '';
alter table societes add column if not exists ville        text not null default '';
alter table societes add column if not exists code_postal  text not null default '';
alter table societes add column if not exists pays         text not null default 'TN';

-- Message TEIF préparé pour une facture (une seule ligne par facture). `statut` : prete | signee | deposee | validee | rejetee
-- (seul « prete » est utilisé tant que la signature et le dépôt ne sont pas en place). Pas de suppression en cascade : la pièce est conservée.
create table if not exists facture_einvoice (
  facture_id   uuid primary key references factures(id) on delete restrict,
  statut       text not null default 'prete',
  teif_version text not null,
  teif_xml     text not null,
  teif_sha256  text not null,
  genere_le    timestamptz not null default now(),
  erreurs      jsonb not null default '[]'::jsonb,
  maj_le       timestamptz not null default now()
);

-- Déclaration douanière : type de déclaration (case « Type déclaration », ex. E)
-- à la place du régime, qui n'est plus saisi (la colonne douane_regime est conservée).
alter table stock_mouvements add column if not exists douane_type_declaration text not null default '';

-- Unité de la quantité d'une ligne (T = tonnes, KG = kilos, vide = autre / non précisée) :
-- l'écart achat - vente est calculé après conversion quand les unités diffèrent.
alter table stock_lignes add column if not exists unite text not null default '';

-- État client : date à laquelle le règlement d'une ligne a été reçu.
alter table honoraires_lignes add column if not exists date_reglement date;

-- Suivi fournisseur : règlements des factures d'achat du stock. Un règlement peut couvrir
-- plusieurs factures (affectations) ; une facture peut être réglée en plusieurs fois.
-- La facture elle-même n'est jamais copiée : c'est le côté achat de stock_mouvements.
create table if not exists fournisseur_reglements (
  id               uuid primary key default gen_random_uuid(),
  societe_id       uuid not null references societes(id) on delete cascade,
  fournisseur_cle  text not null,
  date_reglement   date,
  mode             text not null default 'virement',
  reference        text not null default '',
  banque           text not null default '',
  devise           text not null default 'TND',
  cours            numeric not null default 0,
  rs_taux          numeric not null default 0,
  rs_numero        text not null default '',
  rs_montant       numeric not null default 0,
  note             text not null default '',
  cree_le          timestamptz not null default now(),
  maj_le           timestamptz not null default now()
);
create index if not exists fournisseur_reglements_societe_idx on fournisseur_reglements(societe_id, fournisseur_cle);

create table if not exists fournisseur_affectations (
  reglement_id  uuid not null references fournisseur_reglements(id) on delete cascade,
  mouvement_id  uuid not null references stock_mouvements(id) on delete cascade,
  montant       numeric not null default 0,
  primary key (reglement_id, mouvement_id)
);
create index if not exists fournisseur_affectations_mouvement_idx on fournisseur_affectations(mouvement_id);

-- Fusion de fournisseurs écrits différemment dans le stock (texte libre) : la clé d'origine est regroupée avec la clé retenue,
-- sans modifier les factures du stock ni les règlements. Se défait en supprimant la ligne.
create table if not exists fournisseur_fusions (
  societe_id  uuid not null references societes(id) on delete cascade,
  cle_source  text not null,
  cle_cible   text not null,
  cree_le     timestamptz not null default now(),
  primary key (societe_id, cle_source),
  check (cle_source <> cle_cible)
);

-- Informations de suivi d'une facture d'achat (proforma, titre, chargement).
-- qte_proforma : quantité de la proforma (tonnes), pour suivre ce qui reste à facturer.
create table if not exists fournisseur_suivi (
  mouvement_id     uuid primary key references stock_mouvements(id) on delete cascade,
  num_proforma     text not null default '',
  date_proforma    date,
  montant_proforma numeric not null default 0,
  qte_proforma     numeric not null default 0,
  etat_proforma    text not null default '',
  num_titre        text not null default '',
  etat_chargement  text not null default '',
  vu_passe         text not null default ''
);

-- Suivi bancaire : comptes bancaires d'une société et leurs mouvements (relevé retravaillé par le
-- cabinet). Débit et crédit sont ceux de la BANQUE : le débit sort du compte, le crédit y entre ;
-- la vue « société » les inverse à l'affichage, rien n'est stocké en double.
create table if not exists comptes_bancaires (
  id           uuid primary key default gen_random_uuid(),
  societe_id   uuid not null references societes(id) on delete cascade,
  banque       text not null default '',
  devise       text not null default 'TND',
  numero       text not null default '',
  solde_depart numeric not null default 0,
  date_depart  date,
  -- Solde indiqué par le relevé de la banque, pour contrôler le solde calculé.
  solde_reel   numeric,
  date_reel    date,
  ordre        int not null default 0,
  cree_le      timestamptz not null default now()
);
create index if not exists comptes_bancaires_societe_idx on comptes_bancaires(societe_id, ordre);

create table if not exists mouvements_bancaires (
  id           uuid primary key default gen_random_uuid(),
  societe_id   uuid not null references societes(id) on delete cascade,
  compte_id    uuid not null references comptes_bancaires(id) on delete cascade,
  date_op      date not null,
  date_valeur  date,
  libelle      text not null default '',
  details      text not null default '',
  reference    text not null default '',
  num_piece    text not null default '',
  debit        numeric not null default 0,
  credit       numeric not null default 0,
  type         text not null default 'autre',
  ordre        int not null default 0,
  cree_le      timestamptz not null default now()
);
create index if not exists mouvements_bancaires_compte_idx on mouvements_bancaires(compte_id, date_op, ordre);

-- Cours d'une opération de change (TND pour 1 unité de devise), lu dans le libellé ou le n° de pièce.
alter table mouvements_bancaires add column if not exists cours numeric;

-- Les deux jambes d'un même change (sortie d'un compte en devise, entrée d'un compte en dinars, ou l'inverse) : chacune pointe vers l'autre.
-- Le cours réel (dinars ÷ devise) se calcule à partir des deux montants, il n'est pas stocké.
alter table mouvements_bancaires add column if not exists change_lie_id uuid references mouvements_bancaires(id) on delete set null;
create index if not exists mouvements_bancaires_change_idx on mouvements_bancaires(change_lie_id) where change_lie_id is not null;

-- Règlement client relié à un encaissement du suivi bancaire (crédit d'un compte de la devise de la fiche). Sans index unique : un
-- encaissement peut alimenter plusieurs fiches (factures de deux exercices), chacune avec son règlement.
alter table suivi_devise_mouvements add column if not exists mouvement_bancaire_id uuid references mouvements_bancaires(id) on delete set null;
create index if not exists suivi_devise_mouvements_bancaire_idx on suivi_devise_mouvements(mouvement_bancaire_id) where mouvement_bancaire_id is not null;
-- Répartition d'un règlement sur les factures de la fiche (quel que soit leur lot), comme fournisseur_affectations.
create table if not exists suivi_devise_affectations (
  mouvement_id uuid not null references suivi_devise_mouvements(id) on delete cascade,
  facture_id   uuid not null references suivi_devise_factures(id) on delete cascade,
  montant      numeric not null default 0,
  primary key (mouvement_id, facture_id)
);
create index if not exists suivi_devise_affectations_facture_idx on suivi_devise_affectations(facture_id);

-- Rapprochement mensuel d'un compte : solde réel de la banque en fin de mois (celui du relevé), et opérations en cours
-- (écrites chez la société, pas encore passées en banque). Le solde théorique se calcule, il n'est pas stocké.
create table if not exists releves_mensuels (
  compte_id  uuid not null references comptes_bancaires(id) on delete cascade,
  mois       text not null check (mois ~ '^[0-9]{4}-[0-9]{2}$'),
  solde_reel numeric,
  note       text not null default '',
  primary key (compte_id, mois)
);
create table if not exists operations_en_cours (
  id          uuid primary key default gen_random_uuid(),
  compte_id   uuid not null references comptes_bancaires(id) on delete cascade,
  mois        text not null check (mois ~ '^[0-9]{4}-[0-9]{2}$'),
  designation text not null default '',
  debit       numeric not null default 0,
  credit      numeric not null default 0,
  ordre       int not null default 0,
  cree_le     timestamptz not null default now()
);
create index if not exists operations_en_cours_compte_idx on operations_en_cours(compte_id, mois, ordre);
-- Ligne à revoir (le « jaune » du classeur du cabinet) et note libre.
alter table mouvements_bancaires add column if not exists a_revoir boolean not null default false;
alter table mouvements_bancaires add column if not exists note text not null default '';

-- Rapprochement : un règlement fournisseur correspond à un seul mouvement bancaire.
alter table fournisseur_reglements add column if not exists mouvement_bancaire_id uuid references mouvements_bancaires(id) on delete set null;
create unique index if not exists fournisseur_reglements_mouvement_idx on fournisseur_reglements(mouvement_bancaire_id) where mouvement_bancaire_id is not null;

-- Bordereaux de remise : la colonne des montants de chèques s'appelait « montant_bordereau » dans une première
-- version ; elle porte désormais « montant_cheque » (« montant » est le montant du bordereau). Idempotent.
update collecte_lignes
   set data = (data - 'montant_bordereau') || jsonb_build_object('montant_cheque', data -> 'montant_bordereau')
 where onglet = 'bordereaux_remise_cheques' and data ? 'montant_bordereau' and not (data ? 'montant_cheque');

-- Bordereaux de remise : « Date de valeur » devient « Date d'échéance » (clé date_echeance). Idempotent.
update collecte_lignes
   set data = (data - 'date_valeur') || jsonb_build_object('date_echeance', data -> 'date_valeur')
 where onglet = 'bordereaux_remise_cheques' and data ? 'date_valeur' and not (data ? 'date_echeance');
update collecte_lignes set data = data - 'date_valeur' where onglet = 'bordereaux_remise_cheques' and data ? 'date_valeur';

alter table fournisseur_suivi add column if not exists qte_proforma numeric not null default 0;

-- Cours de change : moyenne mensuelle du marché interbancaire (TND pour `unite` unités de devise), par devise, année et mois.
-- Les devises sont libres (USD, GBP, EUR au départ, d'autres s'ajoutent) ; supprimer une devise supprime ses cours.
create table if not exists devises_change (
  code    text primary key,
  libelle text not null default '',
  unite   int  not null default 1,   -- ex. JPY : cours pour 1000 unités
  ordre   int  not null default 0
);
insert into devises_change (code, libelle, unite, ordre)
  select * from (values ('USD', 'Dollar des USA', 1, 1), ('GBP', 'Livre Sterling', 1, 2), ('EUR', 'Euro', 1, 3)) as d(code, libelle, unite, ordre)
  where not exists (select 1 from devises_change);
create table if not exists cours_change (
  devise text not null references devises_change(code) on delete cascade on update cascade,
  annee  int  not null,
  mois   int  not null check (mois between 1 and 12),
  cours  numeric not null check (cours > 0),
  maj_le timestamptz not null default now(),
  primary key (devise, annee, mois)
);

-- État SWIFT : virements SWIFT en dinars à justifier par des factures d'achat en devise.
create table if not exists swift_virements (
  id             uuid primary key default gen_random_uuid(),
  societe_id     uuid not null references societes(id) on delete cascade,
  date_operation date,
  montant        numeric not null default 0,
  libelle        text not null default '',
  banque         text not null default '',
  envoye         boolean not null default false,
  cree_par       text not null default '',
  cree_le        timestamptz not null default now(),
  maj_le         timestamptz not null default now()
);
create table if not exists swift_factures (
  id            uuid primary key default gen_random_uuid(),
  virement_id   uuid not null references swift_virements(id) on delete cascade,
  num_facture   text not null default '',
  montant_devise numeric not null default 0,
  devise        text not null default 'EUR',
  taux          numeric not null default 0,
  montant_tnd   numeric not null default 0,
  ordre         int not null default 0,
  piece_nom     text not null default '',
  piece_data_url text,
  cree_par      text not null default '',
  cree_le       timestamptz not null default now()
);
create index if not exists swift_virements_societe on swift_virements (societe_id);
create index if not exists swift_factures_virement on swift_factures (virement_id);
-- Fournisseur qui a émis la facture d'achat (texte libre, facultatif).
alter table swift_factures add column if not exists fournisseur text not null default '';

-- Équivalent en devise du virement, indiqué par la société : c'est avec lui que ses factures sont comparées (pas avec le dinar).
alter table swift_virements add column if not exists equivalent_devise numeric;
alter table swift_virements add column if not exists devise text not null default '';

-- Mots de passe des employés : empreinte scrypt (voir server/passwords.js). L'ancienne colonne en clair `mot_de_passe` n'est plus
-- écrite : un compte hérité est converti à sa prochaine connexion réussie, puis la valeur en clair est effacée.
alter table employes add column if not exists mdp_hash text;
-- Blocage de connexion (force brute) : persistant, il survit au redémarrage du serveur (voir server/loginGuard.js).
-- portee : 'compte' (identifiant depuis une adresse), 'identifiant' (depuis toutes les adresses), 'adresse' (tous les identifiants).
create table if not exists tentatives_connexion (
  garde       text not null,
  portee      text not null,
  adresse     text not null default '',
  identifiant text not null default '',
  nb          integer not null,
  debut       timestamptz not null default now(),
  primary key (garde, portee, adresse, identifiant)
);
create index if not exists tentatives_connexion_debut on tentatives_connexion (debut);
create index if not exists tentatives_connexion_identifiant on tentatives_connexion (identifiant);
-- Version des sessions du compte : chaque jeton porte la version courante ; un changement de mot de passe l'incrémente, ce qui
-- déconnecte toutes les anciennes sessions, sans dépendre d'aucune horloge (voir server/auth.js).
alter table employes add column if not exists session_version integer not null default 0;
-- Sessions ouvertes, une par appareil / navigateur (voir server/sessions.js) : liste « appareils connectés » et révocation d'une seule session.
create table if not exists sessions_connexion (
  id                uuid primary key default gen_random_uuid(),
  compte            text not null,
  adresse           text not null default '',
  navigateur        text not null default '',
  cree_le           timestamptz not null default now(),
  derniere_activite timestamptz not null default now(),
  expire_le         timestamptz not null,
  revoquee_le       timestamptz
);
create index if not exists sessions_connexion_compte on sessions_connexion (compte);
alter table app_meta add column if not exists session_version integer not null default 0;
-- Double authentification de l'administrateur (TOTP, voir server/totp.js) : secret chiffré, jamais en clair.
alter table app_meta add column if not exists totp_actif boolean not null default false;
alter table app_meta add column if not exists totp_secret text;
alter table app_meta add column if not exists totp_attente text;
alter table app_meta add column if not exists totp_dernier_pas bigint;
alter table app_meta add column if not exists codes_secours jsonb not null default '[]'::jsonb;
create table if not exists password_tokens (
  id         uuid primary key default gen_random_uuid(),
  employe_id uuid not null references employes(id) on delete cascade,
  token_hash text not null unique,
  but        text not null check (but in ('activation', 'reset')),
  expires_at timestamptz not null,
  used_at    timestamptz,
  cree_par   text not null default '',
  cree_le    timestamptz not null default now()
);
create index if not exists password_tokens_employe_idx on password_tokens (employe_id);

-- Le journal d'activité est en ajout seul : aucune modification ni suppression de ligne par l'application. Un administrateur de
-- base de données peut encore retirer ce déclencheur : pour une piste d'audit infalsifiable, il faut aussi l'envoyer à un stockage externe.
create or replace function journal_ajout_seul() returns trigger as $$
begin
  raise exception 'Le journal d''activité est en ajout seul';
end;
$$ language plpgsql;
drop trigger if exists journal_ajout_seul_trg on journal;
create trigger journal_ajout_seul_trg before update or delete on journal for each row execute function journal_ajout_seul();

-- ── Signature électronique des factures (El Fatoora, étape 2) ───────────────────────────────────────────────────
-- Certificat du cabinet (.p12/.pfx) : conservé CHIFFRÉ (AES-256-GCM, clé = SIGNATURE_CLE_SECRET du serveur, jamais en base). Le mot de
-- passe du certificat n'est jamais enregistré. Une seule ligne (id = 1). Les métadonnées en clair (sujet, validité, empreinte) servent à l'écran.
create table if not exists signature_certificat (
  id          int primary key default 1 check (id = 1),
  p12_chiffre bytea       not null,
  sujet       text        not null,
  emetteur    text        not null,
  serie       text        not null,
  valide_du   timestamptz not null,
  valide_au   timestamptz not null,
  empreinte   text        not null,
  charge_le   timestamptz not null default now(),
  charge_par  text        not null default ''
);

alter table facture_einvoice add column if not exists teif_signe_xml            text;
alter table facture_einvoice add column if not exists teif_signe_sha256         text;
alter table facture_einvoice add column if not exists signe_le                  timestamptz;
alter table facture_einvoice add column if not exists signe_empreinte_certificat text;

-- Une fois la facture électronique sortie du stade « prête », les messages (non signé et signé) ne changent plus : toute correction passe par un avoir.
create or replace function facture_einvoice_pieces_figees() returns trigger as $$
begin
  if old.statut <> 'prete' and (
       new.teif_xml is distinct from old.teif_xml
    or new.teif_sha256 is distinct from old.teif_sha256
    or new.teif_signe_xml is distinct from old.teif_signe_xml
    or new.teif_signe_sha256 is distinct from old.teif_signe_sha256
    or new.signe_le is distinct from old.signe_le
    or new.signe_empreinte_certificat is distinct from old.signe_empreinte_certificat) then
    raise exception 'Une facture électronique signée ou déposée ne peut plus être modifiée';
  end if;
  return new;
end;
$$ language plpgsql;
drop trigger if exists facture_einvoice_pieces_figees_trg on facture_einvoice;
create trigger facture_einvoice_pieces_figees_trg before update on facture_einvoice for each row execute function facture_einvoice_pieces_figees();

-- ── Dépôt chez TTN et suivi (El Fatoora, étape 3) ───────────────────────────────────────────────────────────────
-- Accès au service web de TTN : adresse, identifiant, mot de passe (CHIFFRÉ comme le certificat de signature), matricule déclaré chez TTN.
-- `environnement` : « test » ou « reel » (bandeau d'avertissement dans l'application). Une seule ligne (id = 1).
create table if not exists ttn_connexion (
  id           int primary key default 1 check (id = 1),
  url          text        not null,
  login        text        not null,
  mdp_chiffre  bytea       not null,
  matricule    text        not null default '',
  environnement text       not null default 'test' check (environnement in ('test', 'reel')),
  maj_le       timestamptz not null default now(),
  maj_par      text        not null default ''
);

-- Dernier essai de connexion (réussi ou non) : sert à la liste de mise en route de l'écran Facturation. Remis à zéro quand les accès changent.
alter table ttn_connexion add column if not exists dernier_essai_le timestamptz;
alter table ttn_connexion add column if not exists dernier_essai_ok  boolean;

alter table facture_einvoice add column if not exists depose_le           timestamptz;
alter table facture_einvoice add column if not exists ttn_message         text;
alter table facture_einvoice add column if not exists ttn_ref             text;
alter table facture_einvoice add column if not exists ttn_ref_date        timestamptz;
alter table facture_einvoice add column if not exists ttn_qr_png          text;
alter table facture_einvoice add column if not exists ttn_xml             text;
alter table facture_einvoice add column if not exists ttn_acquittements   jsonb;
alter table facture_einvoice add column if not exists ttn_derniere_erreur text;
alter table facture_einvoice add column if not exists ttn_verifie_le      timestamptz;

-- Règle d'immutabilité complétée : le message TTN, une fois reçu, ne change plus, et une facture REJETÉE (jamais acceptée) peut
-- seulement revenir à « prête » (réouverture), ce qui efface signature et dépôt pour corriger puis signer à nouveau.
create or replace function facture_einvoice_pieces_figees() returns trigger as $$
begin
  if old.statut = 'rejetee' and new.statut = 'prete' then
    return new;
  end if;
  if old.statut <> 'prete' and (
       new.teif_xml is distinct from old.teif_xml
    or new.teif_sha256 is distinct from old.teif_sha256
    or new.teif_signe_xml is distinct from old.teif_signe_xml
    or new.teif_signe_sha256 is distinct from old.teif_signe_sha256
    or new.signe_le is distinct from old.signe_le
    or new.signe_empreinte_certificat is distinct from old.signe_empreinte_certificat
    or (old.ttn_xml is not null and new.ttn_xml is distinct from old.ttn_xml)) then
    raise exception 'Une facture électronique signée ou déposée ne peut plus être modifiée';
  end if;
  return new;
end;
$$ language plpgsql;

-- Administrateurs (plusieurs comptes). Le compte historique de app_meta devient l'administrateur principal (migration dans ensureSchema.js) :
-- il ne peut être ni désactivé ni réinitialisé par un autre administrateur. Chaque administrateur a son mot de passe, sa double
-- authentification, ses sessions (compte « admin:<id> ») et sa version des sessions.
create table if not exists administrateurs (
  id                uuid primary key default gen_random_uuid(),
  identifiant       text not null,
  mdp_hash          text not null,
  nom               text not null,
  fonction          text not null default '',
  statut            text not null default 'actif' check (statut in ('actif', 'desactive')),
  principal         boolean not null default false,
  doit_changer_mdp  boolean not null default false,
  session_version   integer not null default 0,
  last_login        timestamptz,
  totp_actif        boolean not null default false,
  totp_secret       text,
  totp_attente      text,
  totp_dernier_pas  bigint,
  codes_secours     jsonb not null default '[]'::jsonb,
  cree_par          text not null default '',
  cree_le           timestamptz not null default now()
);
create unique index if not exists administrateurs_identifiant_uq on administrateurs (lower(identifiant));
create unique index if not exists administrateurs_principal_uq on administrateurs (principal) where principal;

-- Messagerie : l'administrateur qui a écrit un message du cabinet, et l'état « lu » des messages reçus par le cabinet, propre à chaque administrateur.
alter table messages add column if not exists admin_id uuid references administrateurs(id) on delete set null;
create table if not exists messages_lus_admin (
  message_id uuid not null references messages(id) on delete cascade,
  admin_id   uuid not null references administrateurs(id) on delete cascade,
  lu_le      timestamptz not null default now(),
  primary key (message_id, admin_id)
);
create index if not exists messages_lus_admin_admin on messages_lus_admin (admin_id);
-- Notes de collecte : la personne qui a écrit (identifiant d'employé ou « admin:<id> »), pour afficher son nom.
alter table collecte_notes add column if not exists auteur_ref text;

-- Envoi par lignes : option de la collecte (activée par le cabinet) ; une ligne complétée par la société est envoyée au cabinet à l'enregistrement
-- (envoyee_le) : figée côté société, vue en vert côté cabinet. Elle ne revient à la société que par « Reprendre » (société) ou un renvoi du cabinet.
alter table collectes add column if not exists envoi_par_lignes boolean not null default false;
-- Consigne du cabinet affichée au client sur la collecte (Récap : « Instruction visible par le client »).
alter table collectes add column if not exists consigne text not null default '';
alter table collecte_lignes add column if not exists envoyee_le timestamptz;

-- Cours de change par rapport au dollar (USD pour 1 unité de la devise de la facture), à côté du cours en dinars : facture d'achat et de vente.
alter table stock_mouvements add column if not exists achat_cours_usd numeric not null default 0;
alter table stock_mouvements add column if not exists vente_cours_usd numeric not null default 0;

-- Cours de change par rapport au dollar : moyenne mensuelle, par devise (USD pour `unite` unités de la devise), saisie dans « Cours de change »
-- à côté des cours en dinars. Proposée dans les factures du stock, avant le cours croisé calculé.
create table if not exists cours_change_usd (
  devise text not null references devises_change(code) on delete cascade on update cascade,
  annee  int  not null,
  mois   int  not null check (mois between 1 and 12),
  cours  numeric not null check (cours > 0),
  maj_le timestamptz not null default now(),
  primary key (devise, annee, mois)
);

-- Messagerie : réactions aux messages ({ "👍": ["admin:<id>", "<employé>"] }) ; une personne ne peut mettre qu'une fois la même réaction.
alter table messages add column if not exists reactions jsonb not null default '{}'::jsonb;

-- Identifiant d'envoi choisi par l'écran : un même envoi rejoué (réseau, nouvel essai) ne crée jamais deux messages.
alter table messages add column if not exists client_id text;
create unique index if not exists messages_client_id_idx on messages (conversation_id, auteur_id, client_id) where client_id is not null;

-- Encaissement en devise converti en dinars : quelle part de l'encaissement (crédit d'un compte en devise) a été vendue par quel change (sortie du même compte).
-- Le cours réel de chaque change vient de ses deux jambes ; rien n'est recalculé avec, c'est une information de suivi.
create table if not exists encaissement_changes (
  encaissement_id uuid not null references mouvements_bancaires(id) on delete cascade,
  change_id       uuid not null references mouvements_bancaires(id) on delete cascade,
  montant         numeric(18,3) not null check (montant > 0),
  primary key (encaissement_id, change_id)
);
create index if not exists encaissement_changes_change_idx on encaissement_changes(change_id);

-- Paie des sociétés clientes (docs/paie/README.md). Montants en MILLIMES entiers (bigint), taux en points de base (50 = 0,5 %).
-- Les bulletins ne sont calculés et figés qu'à la clôture du mois (paie_bulletins) : un mois clôturé n'est jamais recalculé.
create table if not exists paie_societes (
  societe_id         uuid primary key references societes(id) on delete cascade,
  cnss_matricule     text not null default '',
  cnss_cle           text not null default '',
  code_exploitation  text not null default '0000',
  taux_at_bp         int  not null default 50 check (taux_at_bp between 0 and 1000),
  taux_tfp_bp        int  not null default 200 check (taux_tfp_bp between 0 and 1000),
  taux_foprolos_bp   int  not null default 100 check (taux_foprolos_bp between 0 and 1000),
  echeance_mensuelle int  not null default 28 check (echeance_mensuelle in (15, 28)),
  maj_le             timestamptz not null default now()
);
create table if not exists paie_salaries (
  id             uuid primary key default gen_random_uuid(),
  societe_id     uuid not null references societes(id) on delete cascade,
  nom            text not null,
  prenom         text not null default '',
  fonction       text not null default '',
  cin            text not null default '',
  cnss_matricule text not null default '',
  cnss_cle       text not null default '',
  date_entree    date,
  date_sortie    date,
  chef_famille   boolean not null default false,
  enfants        int not null default 0 check (enfants between 0 and 20),
  base           bigint not null default 0 check (base >= 0),
  transport      bigint not null default 0 check (transport >= 0),
  prime_fixe     bigint not null default 0 check (prime_fixe >= 0),
  regime         int not null default 48 check (regime in (40, 48)),
  banque         text not null default '',
  rib            text not null default '',
  cree_le        timestamptz not null default now(),
  maj_le         timestamptz not null default now()
);
create index if not exists paie_salaries_societe_idx on paie_salaries(societe_id);
-- État civil du salarié ('' = non renseigné). Il ne change pas le calcul : seule la case chef de famille compte pour l'IRPP.
alter table paie_salaries add column if not exists etat_civil text not null default '' check (etat_civil in ('', 'celibataire', 'marie', 'divorce', 'veuf'));
create table if not exists paie_variables (
  salarie_id  uuid not null references paie_salaries(id) on delete cascade,
  mois        text not null check (mois ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  jours       numeric(5,2) not null default 26 check (jours between 0 and 31),
  absences    numeric(5,2) not null default 0 check (absences between 0 and 31),
  hs_heures   numeric(6,2) not null default 0 check (hs_heures >= 0),
  hs_montant  bigint not null default 0 check (hs_montant >= 0),
  prime       bigint not null default 0 check (prime >= 0),
  panier      bigint not null default 0 check (panier >= 0),
  avance      bigint not null default 0 check (avance >= 0),
  conges_pris numeric(5,2) not null default 0 check (conges_pris >= 0),
  maj_le      timestamptz not null default now(),
  primary key (salarie_id, mois)
);
create table if not exists paie_mois (
  societe_id    uuid not null references societes(id) on delete cascade,
  mois          text not null check (mois ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  statut        text not null default 'ouvert' check (statut in ('ouvert', 'cloture')),
  publie        boolean not null default false,
  confirmations jsonb not null default '[]'::jsonb,
  cloture_le    timestamptz,
  cloture_par   text,
  primary key (societe_id, mois)
);
create table if not exists paie_bulletins (
  salarie_id uuid not null references paie_salaries(id) on delete cascade,
  mois       text not null,
  societe_id uuid not null references societes(id) on delete cascade,
  donnees    jsonb not null,
  cree_le    timestamptz not null default now(),
  primary key (salarie_id, mois)
);
create index if not exists paie_bulletins_societe_idx on paie_bulletins(societe_id, mois);
create table if not exists paie_parametres (
  id         uuid primary key default gen_random_uuid(),
  cle        text not null,
  valeur     jsonb,
  date_effet date not null,
  source     text not null default '',
  cree_par   text not null default '',
  cree_le    timestamptz not null default now()
);
create table if not exists paie_declarations (
  societe_id uuid not null references societes(id) on delete cascade,
  type       text not null check (type in ('mensuelle', 'cnss', 'annuelle')),
  periode    text not null,
  deposee_le date not null,
  reference  text not null default '',
  par        text not null default '',
  primary key (societe_id, type, periode)
);

-- Primes et indemnités de la paie (docs/paie/README.md). Le cabinet tient le catalogue (calcul, CNSS, IRPP de chaque prime) ; chaque
-- société choisit les primes qu'elle verse, crée ses groupes de salariés avec un montant par prime de groupe, et chaque salarié reçoit
-- les montants de son groupe plus ses indemnités individuelles. Montants en millimes. Ajouts seulement.
create table if not exists paie_primes (
  id      uuid primary key default gen_random_uuid(),
  code    text not null unique,
  libelle text not null,
  type    text not null check (type in ('individuelle', 'groupe')),
  calcul  text not null default 'mensuel' check (calcul in ('mensuel', 'jour')),
  cnss    boolean not null default true,
  irpp    boolean not null default true,
  ordre   int not null default 0,
  actif   boolean not null default true,
  maj_le  timestamptz not null default now()
);
-- Catalogue de départ : n'écrase jamais un réglage du cabinet (ON CONFLICT DO NOTHING) ; une prime retirée reste « actif = false ».
insert into paie_primes (code, libelle, type, calcul, cnss, irpp, ordre) values
  ('IND_FONCTION', 'Indemnité de fonction', 'individuelle', 'mensuel', true, true, 1),
  ('PRIME_RESPONSABILITE', 'Prime de responsabilité', 'individuelle', 'mensuel', true, true, 2),
  ('FRAIS_DEPLACEMENT', 'Frais de déplacement', 'individuelle', 'mensuel', false, false, 3),
  ('PRIME_RISQUE', 'Prime de risque', 'individuelle', 'mensuel', true, true, 4),
  ('PRIME_SALISSURE', 'Prime de salissure', 'individuelle', 'mensuel', true, true, 5),
  ('PRIME_CHALEUR', 'Prime de chaleur', 'individuelle', 'mensuel', true, true, 6),
  ('PRIME_SPECIALE', 'Prime spéciale', 'individuelle', 'mensuel', true, true, 7),
  ('COMMISSIONS', 'Commissions', 'individuelle', 'mensuel', true, true, 8),
  ('PRIME_LOGEMENT', 'Prime de logement', 'individuelle', 'mensuel', true, true, 9),
  ('AUTRES_PRIMES', 'Autres primes', 'individuelle', 'mensuel', true, true, 10),
  ('PRIMES_DIVERSES', 'Primes diverses', 'individuelle', 'mensuel', true, true, 11),
  ('TICKETS_RESTAURANT', 'Tickets restaurant', 'individuelle', 'mensuel', false, false, 12),
  ('AUTRES_INDEMNITES', 'Autres indemnités', 'individuelle', 'mensuel', true, true, 13),
  ('RAPPEL_SALAIRE', 'Rappel de salaire', 'individuelle', 'mensuel', true, true, 14),
  ('G_TRANSPORT', 'Indemnité de transport', 'groupe', 'mensuel', true, true, 101),
  ('G_LOGEMENT', 'Indemnité de logement', 'groupe', 'mensuel', true, true, 102),
  ('G_LAIT', 'Prime de lait', 'groupe', 'mensuel', true, true, 103),
  ('G_PANIER', 'Prime de panier', 'groupe', 'mensuel', true, false, 104),
  ('G_PRESENCE', 'Prime de présence', 'groupe', 'mensuel', true, true, 105),
  ('G_DEPLACEMENT', 'Prime de déplacement', 'groupe', 'mensuel', true, true, 106),
  ('G_CAISSE', 'Prime de caisse', 'groupe', 'mensuel', true, true, 107),
  ('G_ASSIDUITE', 'Prime d''assiduité', 'groupe', 'mensuel', true, true, 108),
  ('G_SALISSURE', 'Indemnité de salissure', 'groupe', 'mensuel', true, true, 109)
on conflict (code) do nothing;
create table if not exists paie_societe_primes (
  societe_id uuid not null references societes(id) on delete cascade,
  prime_id   uuid not null references paie_primes(id) on delete cascade,
  primary key (societe_id, prime_id)
);
create table if not exists paie_groupes (
  id         uuid primary key default gen_random_uuid(),
  societe_id uuid not null references societes(id) on delete cascade,
  nom        text not null,
  ordre      int not null default 0,
  cree_le    timestamptz not null default now()
);
create index if not exists paie_groupes_societe_idx on paie_groupes(societe_id);
create table if not exists paie_groupe_montants (
  groupe_id uuid not null references paie_groupes(id) on delete cascade,
  prime_id  uuid not null references paie_primes(id) on delete cascade,
  montant   bigint not null default 0 check (montant >= 0),
  primary key (groupe_id, prime_id)
);
alter table paie_salaries add column if not exists groupe_id uuid references paie_groupes(id) on delete set null;
create table if not exists paie_salarie_primes (
  salarie_id uuid not null references paie_salaries(id) on delete cascade,
  prime_id   uuid not null references paie_primes(id) on delete cascade,
  montant    bigint not null default 0 check (montant >= 0),
  primary key (salarie_id, prime_id)
);

-- Paie : net mensuel convenu (millimes). Rempli, un complément de salaire porte le net à ce montant, au prorata des jours travaillés.
alter table paie_salaries add column if not exists net_convenu bigint check (net_convenu is null or net_convenu >= 0);

-- Paie : toutes les primes du catalogue sont mensuelles (décision du 16/12/2026). Migration ponctuelle : la ligne de paie_migrations
-- n'est insérée qu'une fois, donc la mise à jour ne se rejoue jamais et un calcul « par jour » choisi plus tard par le cabinet reste.
create table if not exists paie_migrations (cle text primary key, faite_le timestamptz not null default now());
with faite as (insert into paie_migrations (cle) values ('primes_mensuelles') on conflict (cle) do nothing returning cle)
update paie_primes set calcul = 'mensuel', maj_le = now() where calcul = 'jour' and exists (select 1 from faite);

-- Circuit stock, fournisseurs, banque, ventes en devise (décision du 19/12/2026) : rattachements et rapprochements automatiques.
-- Nom d'un client tel qu'il est écrit dans le stock -> client de la fiche devise où ses ventes vont (rattachement choisi une fois).
create table if not exists suivi_devise_alias (
  societe_id uuid not null references societes(id) on delete cascade,
  nom_stock  text not null,
  client     text not null,
  cree_le    timestamptz not null default now(),
  primary key (societe_id, nom_stock)
);
-- Une vente retirée à la main d'une fiche n'y est plus remise automatiquement (elle reste « à reprendre »).
alter table stock_mouvements add column if not exists devise_auto_ecartee boolean not null default false;
-- Règlement créé par le rapprochement automatique de la banque (il se défait d'un clic).
alter table fournisseur_reglements add column if not exists automatique boolean not null default false;
alter table suivi_devise_mouvements add column if not exists automatique boolean not null default false;
-- Rapprochement automatique défait par l'utilisateur : la ligne du relevé n'est plus rapprochée seule.
alter table mouvements_bancaires add column if not exists rapprochement_auto_refuse boolean not null default false;

-- Messagerie : « lu » d'un message de groupe propre à chaque employé (un membre qui lit ne le marque pas lu pour les autres).
create table if not exists messages_lus_employe (
  message_id uuid not null references messages(id) on delete cascade,
  employe_id uuid not null references employes(id) on delete cascade,
  lu_le      timestamptz not null default now(),
  primary key (message_id, employe_id)
);
create index if not exists messages_lus_employe_employe on messages_lus_employe (employe_id);

-- Logo d'une société (en tête des PDF de ses collectes). Table à part : les listes de sociétés restent légères.
create table if not exists societe_logos (
  societe_id uuid primary key references societes(id) on delete cascade,
  image      text not null,
  maj_le     timestamptz not null default now()
);

-- Cachet et signature du cabinet (image PNG détourée, en data URL), apposés sur les factures. Ajout seulement.
alter table app_meta add column if not exists cabinet_cachet text not null default '';
