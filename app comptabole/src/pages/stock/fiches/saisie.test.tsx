// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChampNombre } from "./saisie";

afterEach(cleanup);

describe("un nombre saisi dans le stock", () => {
  it.each([["2,99", 2.99], ["3.25", 3.25], ["1 234,500", 1234.5]])("garde ses décimales : « %s »", (tape, attendu) => {
    const onChange = vi.fn();
    render(<ChampNombre valeur={0} libelle="Cours" decimales={5} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText("Cours"), { target: { value: tape } });
    expect(onChange).toHaveBeenLastCalledWith(attendu);
  });
});
