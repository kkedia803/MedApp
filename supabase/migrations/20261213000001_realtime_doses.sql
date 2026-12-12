-- Live updates for the Today screen. Realtime checks each subscriber's Row Level
-- Security before sending a change. It cannot do that for a delete, so deletes are
-- not published at all: stopping or rescheduling a medicine also updates its row.

alter publication supabase_realtime set (publish = 'insert, update');
alter publication supabase_realtime add table public.doses, public.medicines;
