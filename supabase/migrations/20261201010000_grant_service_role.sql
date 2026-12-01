-- Let the Python loader (service role key) read and write the recon tables through the Data API.
-- Needed when the project does not auto-grant new public tables to the API roles.
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to service_role;
