CREATE TABLE IF NOT EXISTS skm.viewer_accounts (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 username varchar(50) NOT NULL UNIQUE,
 password varchar(255) NOT NULL,
 enabled boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON skm.viewer_accounts FROM PUBLIC;
