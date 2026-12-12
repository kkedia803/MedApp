begin;
select plan(2);

select has_schema('public', 'public schema exists');
select ok(1 + 1 = 2, 'pgTAP runs');

select * from finish();
rollback;
