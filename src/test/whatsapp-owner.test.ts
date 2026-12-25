import { describe, expect, it } from "vitest";
import { isWhatsappOwner } from "../../supabase/functions/_shared/whatsapp-owner.ts";

describe("controle do WhatsApp", () => {
  it("permite somente a conta dona com e-mail confirmado", () => {
    const owners = "dona@exemplo.com";
    expect(isWhatsappOwner("Dona@Exemplo.com", true, owners)).toBe(true);
    expect(isWhatsappOwner("outra@exemplo.com", true, owners)).toBe(false);
    expect(isWhatsappOwner("dona@exemplo.com", false, owners)).toBe(false);
    expect(isWhatsappOwner("dona@exemplo.com", true, undefined)).toBe(false);
  });
});
