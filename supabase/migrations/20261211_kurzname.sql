-- Kurzbezeichnung der Börse (Yahoo shortName). Unterscheidet Titel derselben Firma,
-- z. B. RO.SW «ROCHE I» (Inhaberaktie) und ROP.SW «ROCHE PS» (Genussschein).
alter table zt_instrumente add column if not exists kurzname text;
