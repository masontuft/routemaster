-- A company's public phone number is editable by its owner and can be used in customer messages.
ALTER TABLE companies
    ADD COLUMN phone TEXT
    CHECK (
        phone IS NULL
        OR (
            char_length(phone) <= 30
            AND char_length(regexp_replace(phone, '[^0-9]', '', 'g')) BETWEEN 10 AND 15
        )
    );

UPDATE companies
SET phone = '(208) 475-3348'
WHERE id = 1;
