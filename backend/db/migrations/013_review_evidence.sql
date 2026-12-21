ALTER TABLE public.match_reviews
    ADD COLUMN listing_ids bigint[],
    ADD COLUMN review_bucket text NOT NULL DEFAULT 'ready'
        CHECK (review_bucket IN ('ready','borderline','flagged')),
    ADD COLUMN review_seconds integer CHECK (review_seconds BETWEEN 0 AND 86400),
    ADD CONSTRAINT match_reviews_four_listings CHECK (cardinality(listing_ids) = 4);
CREATE INDEX match_reviews_approved_ids ON public.match_reviews(listing_ids)
    WHERE status = 'approved' AND review_bucket = 'ready';
