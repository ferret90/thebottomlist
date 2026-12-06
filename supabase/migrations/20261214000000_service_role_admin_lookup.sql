-- Allow the create-account Edge Function's service-role client to check admin roles.
-- The function still verifies the caller's JWT before performing this lookup.
grant select on table public.admin_roles to service_role;
