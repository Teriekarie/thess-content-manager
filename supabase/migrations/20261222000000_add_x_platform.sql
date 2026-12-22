-- X (Twitter) as a platform for drafts and for weekly page numbers.
alter table public.posts drop constraint if exists posts_platform_check;
alter table public.posts add constraint posts_platform_check
  check (platform in ('linkedin', 'instagram_facebook', 'tiktok', 'x'));
alter table public.platform_metrics drop constraint if exists platform_metrics_platform_check;
alter table public.platform_metrics add constraint platform_metrics_platform_check
  check (platform in ('linkedin', 'instagram', 'facebook', 'tiktok', 'x'));
