-- Raise the profile-media storage bucket limit to 10 MB.
-- The app still enforces a 5 MB limit for avatars and banners;
-- profile backgrounds are allowed up to 10 MB.
update storage.buckets
set file_size_limit = 10485760
where id = 'profile-media';
