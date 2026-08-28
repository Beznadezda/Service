-- +migrate Up

-- Shot plans (шот-план съёмочного дня) — header per shooting day
CREATE TABLE IF NOT EXISTS shot_plans (
    id BIGSERIAL PRIMARY KEY,
    author_id BIGINT NOT NULL REFERENCES tarelka_users(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    -- ISO date string (YYYY-MM-DD); kept as text so pgx scanning stays trivial
    shoot_date VARCHAR(32),
    -- Call time as minutes from midnight (0..1439); NULL = not set
    day_start_min INT,
    -- Transition/setup durations (minutes). Drive BOTH the derived schedule
    -- and the sequencing optimizer weights (single source of truth).
    move_location_min INT NOT NULL DEFAULT 30,
    relight_min INT NOT NULL DEFAULT 20,
    recamera_min INT NOT NULL DEFAULT 10,
    reart_min INT NOT NULL DEFAULT 10,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_shot_plans_author ON shot_plans(author_id);
CREATE INDEX IF NOT EXISTS idx_shot_plans_created_at ON shot_plans(created_at DESC);

-- Shots (кадры) — first-class rows with stable ids (photo key + reorder identity)
CREATE TABLE IF NOT EXISTS shots (
    id BIGSERIAL PRIMARY KEY,
    shot_plan_id BIGINT NOT NULL REFERENCES shot_plans(id) ON DELETE CASCADE,
    position INT NOT NULL DEFAULT 0,
    -- 10 required ШП fields
    scene_no VARCHAR(32),
    actors TEXT[] NOT NULL DEFAULT '{}',
    script_text TEXT,
    description TEXT,
    storyboard_url TEXT,
    light_note TEXT,
    camera_note TEXT,
    art_note TEXT,
    notes TEXT,
    -- Optimizer attributes
    location VARCHAR(255),
    int_ext VARCHAR(16),
    day_night VARCHAR(16),
    estimated_duration_min INT NOT NULL DEFAULT 30,
    -- Время на перестановку ПЕРЕД этим кадром (минуты). NULL = считать автоматически.
    setup_duration_min INT,
    light_setup VARCHAR(64),
    camera_setup VARCHAR(64),
    art_setup VARCHAR(64),
    -- Anchoring for the optimizer/schedule
    is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
    -- Fixed start as minutes from midnight (0..1439); NULL = free to schedule
    fixed_start_min INT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_shots_plan ON shots(shot_plan_id, position);

-- +migrate Down
DROP INDEX IF EXISTS idx_shots_plan;
DROP TABLE IF EXISTS shots;
DROP INDEX IF EXISTS idx_shot_plans_created_at;
DROP INDEX IF EXISTS idx_shot_plans_author;
DROP TABLE IF EXISTS shot_plans;
