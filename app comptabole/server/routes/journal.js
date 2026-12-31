import { Router } from "express";
import { query } from "../db.js";
import { requireAuth, requireAdmin } from "../auth.js";
import { logAction } from "../journal.js";
import { journalDto } from "../mappers.js";
import { safeRouter } from "../asyncRoutes.js";

export const journalRouter = safeRouter(Router());
journalRouter.use(requireAuth, requireAdmin);

// Les jours et les mois sont ceux du cabinet, quel que soit le fuseau du serveur.
const FUSEAU = "Africa/Tunis";

/** Les mois qui ont des gestes, du plus récent au plus ancien, avec leur nombre (avec et sans les connexions). */
journalRouter.get("/mois", async (_req, res) => {
  const { rows } = await query(
    `select to_char(at at time zone $1, 'YYYY-MM') as mois, count(*)::int as total,
            (count(*) filter (where action not in ('connexion', 'deconnexion')))::int as sans_connexions
       from journal group by 1 order by 1 desc`,
    [FUSEAU],
  );
  res.json(rows.map((r) => ({ mois: r.mois, total: r.total, sansConnexions: r.sans_connexions })));
});

/** Sans paramètre : les 500 gestes les plus récents (tableau de bord). `?mois=AAAA-MM` : tous les gestes de ce mois. */
journalRouter.get("/", async (req, res) => {
  const mois = req.query.mois;
  if (mois === undefined) {
    const { rows } = await query("select * from journal order by at desc limit 500");
    return res.json(rows.map(journalDto));
  }
  if (typeof mois !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(mois))
    return res.status(400).json({ error: "Mois invalide" });
  const { rows } = await query(
    `select * from journal
      where at >= ($1::date)::timestamp at time zone $2
        and at < ($1::date + interval '1 month') at time zone $2
      order by at desc`,
    [`${mois}-01`, FUSEAU],
  );
  res.json(rows.map(journalDto));
});

// Pas de suppression : le journal est en ajout seul (voir aussi le déclencheur de schema.sql).
