-- Run with ON_ERROR_STOP=1 after the migration has been applied twice.
SET ROLE authenticated;
SELECT public.save_sakura_routine(
  NULL,'CI Routine','SQL migration test',100,NULL,true,0,
  '[{"product_id":"11111111-1111-4111-8111-111111111111","size_label":"10ml","quantity":1}]'::jsonb
) AS saved_routine_id;
RESET ROLE;
