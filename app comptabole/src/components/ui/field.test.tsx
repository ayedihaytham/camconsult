// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { Field } from "./field";
import { Input } from "./input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./select";
import { violationsAxe } from "@/test/axe";

afterEach(cleanup);

describe("Field", () => {
  it("relie l'étiquette au champ", () => {
    render(
      <Field label="Raison sociale">
        <Input />
      </Field>,
    );
    expect(screen.getByLabelText("Raison sociale").tagName).toBe("INPUT");
  });

  it("l'aide décrit le champ tant qu'il n'y a pas d'erreur", () => {
    render(
      <Field label="RNE" hint="Sept chiffres et une lettre">
        <Input />
      </Field>,
    );
    const champ = screen.getByLabelText("RNE");
    expect(champ).toHaveProperty("ariaInvalid", null);
    const aide = document.getElementById(champ.getAttribute("aria-describedby")!);
    expect(aide?.textContent).toBe("Sept chiffres et une lettre");
  });

  it("l'erreur remplace l'aide, rend le champ invalide et est annoncée", () => {
    render(
      <Field label="RNE" hint="Sept chiffres et une lettre" error="Ce RNE est déjà utilisé">
        <Input />
      </Field>,
    );
    const champ = screen.getByLabelText("RNE");
    expect(champ.getAttribute("aria-invalid")).toBe("true");
    expect(screen.queryByText("Sept chiffres et une lettre")).toBeNull();
    const ids = champ.getAttribute("aria-describedby")!.split(" ");
    expect(ids.map((id) => document.getElementById(id)?.textContent)).toContain("Ce RNE est déjà utilisé");
  });

  it("garde l'id et la description déjà posés par le formulaire", () => {
    render(
      <>
        <p id="regle">Règle générale</p>
        <Field label="Code" required>
          <Input id="code-societe" aria-describedby="regle" />
        </Field>
      </>,
    );
    const champ = screen.getByLabelText(/Code/);
    expect(champ.id).toBe("code-societe");
    expect(champ.getAttribute("aria-describedby")).toBe("regle");
    expect(champ.getAttribute("aria-required")).toBe("true");
  });

  it("aucune violation d'accessibilité, avec ou sans erreur", async () => {
    render(
      <form>
        <Field label="Nom" required>
          <Input />
        </Field>
        <Field label="Courriel" error="Adresse invalide">
          <Input type="email" />
        </Field>
      </form>,
    );
    expect(await violationsAxe()).toEqual([]);
  });

  it("un <Select> : l'étiquette, l'aide et l'erreur vont à son déclencheur", () => {
    render(
      <Field label="Devise" hint="Celle de la facture" error="Choisissez une devise" required>
        <Select value="EUR">
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="EUR">EUR</SelectItem>
          </SelectContent>
        </Select>
      </Field>,
    );
    const declencheur = screen.getByRole("combobox", { name: /Devise/ });
    expect(declencheur.getAttribute("aria-invalid")).toBe("true");
    expect(declencheur.getAttribute("aria-required")).toBe("true");
    const decrit = (declencheur.getAttribute("aria-describedby") ?? "").split(" ").map((id) => document.getElementById(id)?.textContent);
    expect(decrit).toContain("Choisissez une devise");
  });
});
