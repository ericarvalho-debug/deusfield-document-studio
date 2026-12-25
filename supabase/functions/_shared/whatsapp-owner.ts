/** Só as contas listadas como donas podem ver o QR Code ou controlar o WhatsApp. */
export function isWhatsappOwner(email: string | undefined, confirmed: boolean, owners: string | undefined) {
  if (!email || !confirmed) return false;
  return (owners || "").split(",").map(value => value.trim().toLowerCase()).filter(Boolean)
    .includes(email.trim().toLowerCase());
}
