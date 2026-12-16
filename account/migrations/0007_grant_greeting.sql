-- Gift greeting (owner, 16 Dec 2026): the words the person sees at the top of their account page while the grant is active,
-- e.g. a congratulation on a prize. Plain text, written by the owner; NULL shows only the premium line.
ALTER TABLE grants ADD COLUMN greeting_uk TEXT;
ALTER TABLE grants ADD COLUMN greeting_en TEXT;
