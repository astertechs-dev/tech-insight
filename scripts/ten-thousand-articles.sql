-- 取り込んだ 1,000 件をもとに、内容が少しずつ違う記事を加えて、10,000 件にする。
-- 元に戻せないので、使い捨ての環境だけで使う（scripts/ci-compose.sh）。
\set ON_ERROR_STOP on

BEGIN;

INSERT INTO articles (id, title, content, body_text, author, category_id, published_at)
OVERRIDING SYSTEM VALUE
SELECT n * 10000 + id, title, content || suffix, body_text || suffix, author, category_id,
       published_at - n * interval '11 days'
FROM articles, generate_series(1, 9) n, LATERAL format(' Case %s-%s.', n, id) suffix;

-- 加えた記事のベクトルは、計算すると 10 分以上かかる。元の記事のベクトルを、わずかにずらして作る
INSERT INTO article_vectors (content_key, model, embedding)
SELECT copy.content_key, vector.model, l2_normalize(vector.embedding + noise.embedding)
FROM articles copy
JOIN articles original ON original.id = copy.id % 10000
JOIN article_vectors vector ON vector.content_key = original.content_key
CROSS JOIN LATERAL (
    SELECT array_agg(random_normal(0, 0.006))::halfvec(384) AS embedding
    FROM generate_series(1, 384)
    WHERE copy.id > 0 -- 記事ごとに、違う値を作り直させる
) noise
WHERE copy.id > 10000;

COMMIT;

VACUUM ANALYZE articles, article_vectors;
