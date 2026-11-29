import { Mail } from "lucide-react";

export const CONTACT_EMAIL = "contact@coursscribe.com";

/** Adresse du service client, avec objet pré-rempli. */
export function ContactLink({ className = "", label = CONTACT_EMAIL, subject = "Question sur CoursScribe" }: { className?: string; label?: string; subject?: string }) {
  return (
    <a
      href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}`}
      data-testid="link-contact"
      className={`inline-flex items-center gap-1.5 font-medium text-primary hover:underline ${className}`}
    >
      <Mail className="h-3.5 w-3.5" /> {label}
    </a>
  );
}
