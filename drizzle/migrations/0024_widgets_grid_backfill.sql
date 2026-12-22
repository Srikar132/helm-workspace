-- Convert the canvas layout (x, y, width, height) into grid order and cell spans.
-- Order: top-to-bottom then left-to-right within each workspace. Spans: pixel
-- size divided by an approximate cell (~170px), clamped to 1..4. x/y/width/height
-- are left untouched so the old layout survives for a rollback.
WITH ordered AS (
  SELECT
    pk,
    (row_number() OVER (PARTITION BY organization_id ORDER BY y, x, id) - 1)::int AS pos
  FROM widgets
)
UPDATE widgets w
SET
  position = ordered.pos,
  col_span = LEAST(4, GREATEST(1, ROUND(w.width / 170.0)))::int,
  row_span = LEAST(4, GREATEST(1, ROUND(COALESCE(w.height, w.width) / 170.0)))::int
FROM ordered
WHERE ordered.pk = w.pk;
--> statement-breakpoint
-- Notes are square previews in the grid whatever size they had on the canvas.
UPDATE widgets SET col_span = 1, row_span = 1 WHERE type = 'markdown';
