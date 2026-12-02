begin;

-- Read directly from the existing authorized Baidu files. Leave immutable
-- attempt snapshots untouched and skip entries replaced after measurement.
do $$
declare paper_id text;
begin
  foreach paper_id in array array['ket-official-four-tests:test-2:full', 'ket-official-four-tests:test-3:full', 'ket-official-four-tests:test-4:full', 'pet-schools-1:test-1:full'] loop
    perform pg_advisory_xact_lock(hashtextextended('exam-publication:' || paper_id, 0));
  end loop;
end $$;

with measured(content_set_id, slot_id, audience, purpose, account_id, account_generation,
  directory_id, file_id, size_bytes, md5, modified_at, duration_ms) as (
  values
    ('ket-official-four-tests:test-2:full', 'ket-official-four-tests:test-2:exam:listening:part-1:group:audio', 'student', 'exam_listening', '3961459272', 'ebf75078-9ae2-437e-a55f-2688405982ed', 'd7cd3e78-777c-4d11-a26c-4c17de37f89f', '948695845707045', 9773547::bigint, null::text, 1794594120::bigint, 407798),
    ('ket-official-four-tests:test-2:full', 'ket-official-four-tests:test-2:exam:listening:part-2:group:audio', 'student', 'exam_listening', '3961459272', 'ebf75078-9ae2-437e-a55f-2688405982ed', 'd7cd3e78-777c-4d11-a26c-4c17de37f89f', '912619534315543', 5856665::bigint, null::text, 1794594120::bigint, 244349),
    ('ket-official-four-tests:test-2:full', 'ket-official-four-tests:test-2:exam:listening:part-3:group:audio', 'student', 'exam_listening', '3961459272', 'ebf75078-9ae2-437e-a55f-2688405982ed', 'd7cd3e78-777c-4d11-a26c-4c17de37f89f', '606754706467313', 6548395::bigint, null::text, 1794594120::bigint, 273215),
    ('ket-official-four-tests:test-2:full', 'ket-official-four-tests:test-2:exam:listening:part-4:group:audio', 'student', 'exam_listening', '3961459272', 'ebf75078-9ae2-437e-a55f-2688405982ed', 'd7cd3e78-777c-4d11-a26c-4c17de37f89f', '555152101453425', 10589851::bigint, null::text, 1794594120::bigint, 441861),
    ('ket-official-four-tests:test-2:full', 'ket-official-four-tests:test-2:exam:listening:part-5:group:audio', 'student', 'exam_listening', '3961459272', 'ebf75078-9ae2-437e-a55f-2688405982ed', 'd7cd3e78-777c-4d11-a26c-4c17de37f89f', '501431901320813', 14498595::bigint, null::text, 1794594120::bigint, 604970),
    ('ket-official-four-tests:test-3:full', 'ket-official-four-tests:test-3:exam:listening:part-1:group:audio', 'student', 'exam_listening', '3961459272', 'ebf75078-9ae2-437e-a55f-2688405982ed', 'd7cd3e78-777c-4d11-a26c-4c17de37f89f', '918913176566973', 10146643::bigint, null::text, 1794594120::bigint, 423367),
    ('ket-official-four-tests:test-3:full', 'ket-official-four-tests:test-3:exam:listening:part-2:group:audio', 'student', 'exam_listening', '3961459272', 'ebf75078-9ae2-437e-a55f-2688405982ed', 'd7cd3e78-777c-4d11-a26c-4c17de37f89f', '483998132178965', 6460129::bigint, null::text, 1794594120::bigint, 269531),
    ('ket-official-four-tests:test-3:full', 'ket-official-four-tests:test-3:exam:listening:part-3:group:audio', 'student', 'exam_listening', '3961459272', 'ebf75078-9ae2-437e-a55f-2688405982ed', 'd7cd3e78-777c-4d11-a26c-4c17de37f89f', '1092499106646047', 6015669::bigint, null::text, 1794594120::bigint, 250984),
    ('ket-official-four-tests:test-3:full', 'ket-official-four-tests:test-3:exam:listening:part-4:group:audio', 'student', 'exam_listening', '3961459272', 'ebf75078-9ae2-437e-a55f-2688405982ed', 'd7cd3e78-777c-4d11-a26c-4c17de37f89f', '548558463324048', 10130367::bigint, null::text, 1794594120::bigint, 422687),
    ('ket-official-four-tests:test-3:full', 'ket-official-four-tests:test-3:exam:listening:part-5:group:audio', 'student', 'exam_listening', '3961459272', 'ebf75078-9ae2-437e-a55f-2688405982ed', 'd7cd3e78-777c-4d11-a26c-4c17de37f89f', '116711001855974', 15049475::bigint, null::text, 1794594120::bigint, 627958),
    ('ket-official-four-tests:test-4:full', 'ket-official-four-tests:test-4:exam:listening:part-1:group:audio', 'student', 'exam_listening', '3961459272', 'ebf75078-9ae2-437e-a55f-2688405982ed', 'd7cd3e78-777c-4d11-a26c-4c17de37f89f', '421659570774104', 10180447::bigint, null::text, 1794594120::bigint, 424777),
    ('ket-official-four-tests:test-4:full', 'ket-official-four-tests:test-4:exam:listening:part-2:group:audio', 'student', 'exam_listening', '3961459272', 'ebf75078-9ae2-437e-a55f-2688405982ed', 'd7cd3e78-777c-4d11-a26c-4c17de37f89f', '860110035668064', 6012539::bigint, null::text, 1794594120::bigint, 250854),
    ('ket-official-four-tests:test-4:full', 'ket-official-four-tests:test-4:exam:listening:part-3:group:audio', 'student', 'exam_listening', '3961459272', 'ebf75078-9ae2-437e-a55f-2688405982ed', 'd7cd3e78-777c-4d11-a26c-4c17de37f89f', '343722553382338', 5340841::bigint, null::text, 1794594120::bigint, 222824),
    ('ket-official-four-tests:test-4:full', 'ket-official-four-tests:test-4:exam:listening:part-4:group:audio', 'student', 'exam_listening', '3961459272', 'ebf75078-9ae2-437e-a55f-2688405982ed', 'd7cd3e78-777c-4d11-a26c-4c17de37f89f', '11606507459380', 10089677::bigint, null::text, 1794594120::bigint, 420989),
    ('ket-official-four-tests:test-4:full', 'ket-official-four-tests:test-4:exam:listening:part-5:group:audio', 'student', 'exam_listening', '3961459272', 'ebf75078-9ae2-437e-a55f-2688405982ed', 'd7cd3e78-777c-4d11-a26c-4c17de37f89f', '767384027125108', 15766871::bigint, null::text, 1794594120::bigint, 657894),
    ('pet-schools-1:test-1:full', 'pet-schools-1:test-1:exam:listening:part-1:group:audio', 'student', 'exam_listening', '3961459272', 'ebf75078-9ae2-437e-a55f-2688405982ed', 'd7cd3e78-777c-4d11-a26c-4c17de37f89f', '497746681648683', 14698289::bigint, null::text, 1795091307::bigint, 613303),
    ('pet-schools-1:test-1:full', 'pet-schools-1:test-1:exam:listening:part-2:group:audio', 'student', 'exam_listening', '3961459272', 'ebf75078-9ae2-437e-a55f-2688405982ed', 'd7cd3e78-777c-4d11-a26c-4c17de37f89f', '779957805404503', 13507637::bigint, null::text, 1795091307::bigint, 563618),
    ('pet-schools-1:test-1:full', 'pet-schools-1:test-1:exam:listening:part-3:group:audio', 'student', 'exam_listening', '3961459272', 'ebf75078-9ae2-437e-a55f-2688405982ed', 'd7cd3e78-777c-4d11-a26c-4c17de37f89f', '402356000341452', 6634157::bigint, null::text, 1795091307::bigint, 276793),
    ('pet-schools-1:test-1:full', 'pet-schools-1:test-1:exam:listening:part-4:group:audio', 'student', 'exam_listening', '3961459272', 'ebf75078-9ae2-437e-a55f-2688405982ed', 'd7cd3e78-777c-4d11-a26c-4c17de37f89f', '82470670940728', 17962879::bigint, null::text, 1795091307::bigint, 749531)
)
update exams_private.exam_shared_media_files as f
set file = f.file || jsonb_build_object('reviewed', true, 'duration_ms', m.duration_ms)
from measured m
where f.content_set_id = m.content_set_id
  and f.slot_id = m.slot_id and f.audience = m.audience and f.purpose = m.purpose
  and f.account_id = m.account_id and f.account_generation = m.account_generation::uuid
  and f.directory_id = m.directory_id::uuid and f.file->>'file_id' = m.file_id
  and (f.file->>'size')::bigint = m.size_bytes
  and f.file->>'md5' is not distinct from m.md5
  and (f.file->>'modified_at')::bigint is not distinct from m.modified_at
  and (f.file->>'duration_ms' is null or f.file->>'reviewed' is distinct from 'true')
  and coalesce((f.file#>>'{slot,segment,endMs}')::bigint, 0) <= m.duration_ms
  and exists (
    select 1 from public.baidu_oauth_credentials a
    where a.id = 'primary' and a.account_id = f.account_id and a.account_generation = f.account_generation
  );

commit;
