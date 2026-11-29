// Envoi des e-mails transactionnels via Resend (API HTTP, sans dépendance).
// Variables : RESEND_API_KEY, MAIL_FROM (par défaut « CoursScribe <no-reply@coursscribe.com> »).

const FROM = process.env.MAIL_FROM || "CoursScribe <no-reply@coursscribe.com>";

export function mailConfigured() {
  return !!process.env.RESEND_API_KEY;
}

async function send(to: string, subject: string, html: string, text: string) {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error("RESEND_API_KEY manquante");
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: FROM, to: [to], subject, html, text, reply_to: "contact@coursscribe.com" }),
  });
  if (!r.ok) throw new Error(`Resend ${r.status}: ${(await r.text()).slice(0, 200)}`);
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export async function sendPasswordReset(to: string, name: string, link: string) {
  const first = esc((name || "").trim().split(/\s+/)[0] || "");
  const hello = first ? `Salut ${first},` : "Salut,";
  const html = `<!doctype html><html lang="fr"><body style="margin:0;background:#FEFEFF;font-family:Helvetica,Arial,sans-serif;color:#1A1033">
<div style="display:none;max-height:0;overflow:hidden">Choisis un nouveau mot de passe pour ton compte CoursScribe. Le lien est valable 1 heure.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FEFEFF"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px">
<tr><td style="padding:0 0 20px;font-size:22px;font-weight:800;letter-spacing:-.3px"><span style="color:#1A1033">Cours</span><span style="color:#7D4FFE">Scribe</span></td></tr>
<tr><td style="background:#ffffff;border:1px solid #E7DEFF;border-radius:16px;overflow:hidden">
  <div style="height:6px;background:linear-gradient(90deg,#7D4FFE,#C49FFF,#FE277E)"></div>
  <div style="padding:32px 28px">
    <h1 style="margin:0 0 14px;font-size:22px;line-height:1.25;color:#1A1033">Un nouveau mot de passe, en une minute</h1>
    <p style="margin:0 0 12px;font-size:15px;line-height:1.6">${hello}</p>
    <p style="margin:0 0 24px;font-size:15px;line-height:1.6">Tu as demandé à réinitialiser le mot de passe de ton compte CoursScribe. Clique sur le bouton pour en choisir un nouveau. Tes cours, tes fiches et ton abonnement restent exactement comme ils sont.</p>
    <p style="margin:0 0 24px"><a href="${link}" style="display:inline-block;background:#7D4FFE;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:14px 26px;border-radius:10px">Choisir mon mot de passe</a></p>
    <p style="margin:0 0 6px;font-size:13px;line-height:1.5;color:#5b5272">Le lien est valable 1 heure et ne fonctionne qu'une seule fois.</p>
    <p style="margin:0 0 18px;font-size:13px;line-height:1.5;color:#5b5272;word-break:break-all">Le bouton ne s'ouvre pas ? Copie cette adresse dans ton navigateur :<br><a href="${link}" style="color:#7D4FFE">${link}</a></p>
    <div style="border-top:1px solid #F0EAFF;padding-top:16px;font-size:13px;line-height:1.5;color:#5b5272">Tu n'es pas à l'origine de cette demande ? Ignore simplement ce message : ton mot de passe actuel reste valable.</div>
  </div>
</td></tr>
<tr><td style="padding:18px 4px;font-size:12px;color:#8a82a0;line-height:1.5">CoursScribe, l'assistant de cours des élèves et étudiants.<br>Besoin d'aide ? Réponds à ce message.</td></tr>
</table></td></tr></table></body></html>`;
  const text = `${hello}\n\nTu as demandé à réinitialiser le mot de passe de ton compte CoursScribe. Ouvre ce lien pour en choisir un nouveau (valable 1 heure, usage unique) :\n${link}\n\nTu n'es pas à l'origine de cette demande ? Ignore ce message : ton mot de passe actuel reste valable.\n\nCoursScribe`;
  await send(to, "Réinitialise ton mot de passe CoursScribe", html, text);
}

export async function sendPasswordChanged(to: string, name: string) {
  const first = esc((name || "").trim().split(/\s+/)[0] || "");
  const hello = first ? `Salut ${first},` : "Salut,";
  const html = `<!doctype html><html lang="fr"><body style="margin:0;background:#FEFEFF;font-family:Helvetica,Arial,sans-serif;color:#1A1033"><table role="presentation" width="100%"><tr><td align="center" style="padding:32px 16px"><table role="presentation" width="100%" style="max-width:520px"><tr><td style="padding:0 0 20px;font-size:22px;font-weight:800"><span>Cours</span><span style="color:#7D4FFE">Scribe</span></td></tr><tr><td style="background:#fff;border:1px solid #E7DEFF;border-radius:16px;padding:28px"><h1 style="margin:0 0 12px;font-size:20px">Ton mot de passe a été modifié</h1><p style="margin:0 0 12px;font-size:15px;line-height:1.6">${hello}</p><p style="margin:0;font-size:15px;line-height:1.6">Le mot de passe de ton compte vient d'être changé et tu as été déconnecté des autres appareils. Si ce n'est pas toi, réponds à ce message tout de suite.</p></td></tr></table></td></tr></table></body></html>`;
  await send(to, "Ton mot de passe CoursScribe a été modifié", html, `${hello}\n\nLe mot de passe de ton compte CoursScribe vient d'être modifié. Si ce n'est pas toi, réponds à ce message tout de suite.`);
}

// ---------- Réception : contact@coursscribe.com -> boîte du propriétaire ----------
import { createHmac, timingSafeEqual } from "node:crypto";

/** Vérifie la signature Svix d'un webhook Resend. */
export function verifyResendWebhook(raw: Buffer | string, headers: Record<string, any>): boolean {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  const id = String(headers["svix-id"] || ""), ts = String(headers["svix-timestamp"] || ""), sigs = String(headers["svix-signature"] || "");
  if (!secret || !id || !ts || !sigs) return false;
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const expected = createHmac("sha256", key).update(`${id}.${ts}.${raw.toString()}`).digest();
  return sigs.split(" ").some((s) => {
    const b = Buffer.from(s.split(",")[1] || "", "base64");
    return b.length === expected.length && timingSafeEqual(b, expected);
  });
}

/** Transfère un message reçu à l'adresse du propriétaire ; « Répondre » écrit à l'expéditeur d'origine. */
export async function forwardReceived(emailId: string) {
  const inboundKey = process.env.RESEND_INBOUND_KEY;
  const to = process.env.CONTACT_FORWARD_TO;
  if (!inboundKey || !to) throw new Error("RESEND_INBOUND_KEY ou CONTACT_FORWARD_TO manquante");
  const r = await fetch(`https://api.resend.com/emails/receiving/${emailId}`, { headers: { Authorization: `Bearer ${inboundKey}` } });
  if (!r.ok) throw new Error(`Resend receiving ${r.status}`);
  const m: any = await r.json();
  const fromHeader: string = m.headers?.from || m.from || "";
  const bare = (fromHeader.match(/<([^>]+)>/)?.[1] || m.from || "").trim();
  const subject = String(m.subject || "(sans objet)");
  const head = `Message reçu sur ${(m.to || []).join(", ")}\nDe : ${fromHeader}\n`;
  const body: any = {
    from: "CoursScribe Contact <no-reply@coursscribe.com>",
    to: [to],
    reply_to: bare || undefined,
    subject: `[Contact] ${subject}`,
    text: `${head}\n${m.text || "(version texte absente, voir la version HTML)"}`,
    html: `<div style="font:13px Arial;color:#5b5272;border-left:3px solid #7D4FFE;padding:6px 10px;margin-bottom:16px;white-space:pre-line">${esc(head)}</div>${m.html || `<pre style="font:inherit;white-space:pre-wrap">${esc(m.text || "")}</pre>`}`,
  };
  const s = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!s.ok) throw new Error(`Resend send ${s.status}: ${(await s.text()).slice(0, 150)}`);
}
