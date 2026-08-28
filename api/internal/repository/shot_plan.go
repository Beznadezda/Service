package repository

import (
	"context"
	"errors"
	"fmt"
	"strconv"
	"strings"

	"github.com/Inc-Tarelka/api/internal/model"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

var (
	// ErrShotPlanNotFound — план не найден или не принадлежит пользователю.
	ErrShotPlanNotFound = errors.New("shot plan not found")
	// ErrShotNotFound — кадр не найден в плане.
	ErrShotNotFound = errors.New("shot not found")
)

// ShotPlanRepository управляет шот-планами и кадрами.
type ShotPlanRepository interface {
	CreatePlan(ctx context.Context, plan *model.ShotPlan) (int64, error)
	ListPlansByAuthor(ctx context.Context, authorID int64) ([]model.ShotPlan, error)
	GetPlan(ctx context.Context, planID, authorID int64) (*model.ShotPlan, error)
	UpdatePlan(ctx context.Context, plan *model.ShotPlan) error
	DeletePlan(ctx context.Context, planID, authorID int64) error

	CreateShot(ctx context.Context, planID, authorID int64, in model.ShotInput) (int64, error)
	UpdateShot(ctx context.Context, planID, shotID, authorID int64, in model.ShotInput) error
	DeleteShot(ctx context.Context, planID, shotID, authorID int64) error
	ReorderShots(ctx context.Context, planID, authorID int64, shotIDs []int64) error
	UpdateStoryboardURL(ctx context.Context, planID, shotID, authorID int64, url string) error

	// OwnsPlan возвращает ErrShotPlanNotFound, если план не принадлежит пользователю.
	OwnsPlan(ctx context.Context, planID, authorID int64) error
}

type shotPlanRepository struct {
	pool *pgxpool.Pool
}

func NewShotPlanRepository(pool *pgxpool.Pool) ShotPlanRepository {
	return &shotPlanRepository{pool: pool}
}

// OwnsPlan проверяет, что план существует, не удалён и принадлежит пользователю.
func (r *shotPlanRepository) OwnsPlan(ctx context.Context, planID, authorID int64) error {
	var exists bool
	err := r.pool.QueryRow(ctx,
		`SELECT EXISTS (SELECT 1 FROM shot_plans WHERE id = $1 AND author_id = $2 AND is_deleted = FALSE)`,
		planID, authorID).Scan(&exists)
	if err != nil {
		return err
	}
	if !exists {
		return ErrShotPlanNotFound
	}
	return nil
}

func (r *shotPlanRepository) CreatePlan(ctx context.Context, plan *model.ShotPlan) (int64, error) {
	query := `INSERT INTO shot_plans
		(author_id, title, shoot_date, day_start_min, move_location_min, relight_min, recamera_min, reart_min)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
		RETURNING id`
	var id int64
	err := r.pool.QueryRow(ctx, query,
		plan.AuthorID, plan.Title, plan.ShootDate, plan.DayStartMin,
		plan.MoveLocationMin, plan.RelightMin, plan.RecameraMin, plan.ReartMin,
	).Scan(&id)
	if err != nil {
		return 0, err
	}
	return id, nil
}

func (r *shotPlanRepository) ListPlansByAuthor(ctx context.Context, authorID int64) ([]model.ShotPlan, error) {
	query := `SELECT id, author_id, title, shoot_date, day_start_min,
			move_location_min, relight_min, recamera_min, reart_min, created_at
		FROM shot_plans
		WHERE author_id = $1 AND is_deleted = FALSE
		ORDER BY created_at DESC`
	rows, err := r.pool.Query(ctx, query, authorID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	plans := make([]model.ShotPlan, 0)
	for rows.Next() {
		var p model.ShotPlan
		if err := rows.Scan(&p.ID, &p.AuthorID, &p.Title, &p.ShootDate, &p.DayStartMin,
			&p.MoveLocationMin, &p.RelightMin, &p.RecameraMin, &p.ReartMin, &p.CreatedAt); err != nil {
			return nil, err
		}
		plans = append(plans, p)
	}
	return plans, rows.Err()
}

func (r *shotPlanRepository) GetPlan(ctx context.Context, planID, authorID int64) (*model.ShotPlan, error) {
	var p model.ShotPlan
	err := r.pool.QueryRow(ctx,
		`SELECT id, author_id, title, shoot_date, day_start_min,
			move_location_min, relight_min, recamera_min, reart_min, created_at
		FROM shot_plans
		WHERE id = $1 AND author_id = $2 AND is_deleted = FALSE`,
		planID, authorID,
	).Scan(&p.ID, &p.AuthorID, &p.Title, &p.ShootDate, &p.DayStartMin,
		&p.MoveLocationMin, &p.RelightMin, &p.RecameraMin, &p.ReartMin, &p.CreatedAt)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrShotPlanNotFound
		}
		return nil, err
	}

	shots, err := r.getShots(ctx, planID)
	if err != nil {
		return nil, err
	}
	p.Shots = shots
	return &p, nil
}

func (r *shotPlanRepository) getShots(ctx context.Context, planID int64) ([]model.Shot, error) {
	rows, err := r.pool.Query(ctx,
		`SELECT id, shot_plan_id, position, scene_no, actors, script_text, description,
			storyboard_url, light_note, camera_note, art_note, notes,
			location, int_ext, day_night, estimated_duration_min, setup_duration_min,
			light_setup, camera_setup, art_setup, is_pinned, fixed_start_min
		FROM shots
		WHERE shot_plan_id = $1
		ORDER BY position, id`,
		planID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	shots := make([]model.Shot, 0)
	for rows.Next() {
		var s model.Shot
		if err := rows.Scan(&s.ID, &s.ShotPlanID, &s.Position, &s.SceneNo, &s.Actors, &s.ScriptText, &s.Description,
			&s.StoryboardURL, &s.LightNote, &s.CameraNote, &s.ArtNote, &s.Notes,
			&s.Location, &s.IntExt, &s.DayNight, &s.EstimatedDurationMin, &s.SetupDurationMin,
			&s.LightSetup, &s.CameraSetup, &s.ArtSetup, &s.IsPinned, &s.FixedStartMin); err != nil {
			return nil, err
		}
		shots = append(shots, s)
	}
	return shots, rows.Err()
}

func (r *shotPlanRepository) UpdatePlan(ctx context.Context, plan *model.ShotPlan) error {
	res, err := r.pool.Exec(ctx,
		`UPDATE shot_plans
		SET title = $1, shoot_date = $2, day_start_min = $3,
			move_location_min = $4, relight_min = $5, recamera_min = $6, reart_min = $7
		WHERE id = $8 AND author_id = $9 AND is_deleted = FALSE`,
		plan.Title, plan.ShootDate, plan.DayStartMin,
		plan.MoveLocationMin, plan.RelightMin, plan.RecameraMin, plan.ReartMin,
		plan.ID, plan.AuthorID)
	if err != nil {
		return err
	}
	if res.RowsAffected() == 0 {
		return ErrShotPlanNotFound
	}
	return nil
}

func (r *shotPlanRepository) DeletePlan(ctx context.Context, planID, authorID int64) error {
	res, err := r.pool.Exec(ctx,
		`UPDATE shot_plans SET is_deleted = TRUE WHERE id = $1 AND author_id = $2 AND is_deleted = FALSE`,
		planID, authorID)
	if err != nil {
		return err
	}
	if res.RowsAffected() == 0 {
		return ErrShotPlanNotFound
	}
	return nil
}

func (r *shotPlanRepository) CreateShot(ctx context.Context, planID, authorID int64, in model.ShotInput) (int64, error) {
	if err := r.OwnsPlan(ctx, planID, authorID); err != nil {
		return 0, err
	}

	duration := 30
	if in.EstimatedDurationMin != nil {
		duration = *in.EstimatedDurationMin
	}
	pinned := false
	if in.IsPinned != nil {
		pinned = *in.IsPinned
	}
	actors := in.Actors
	if actors == nil {
		actors = []string{}
	}

	query := `INSERT INTO shots
		(shot_plan_id, position, scene_no, actors, script_text, description,
			light_note, camera_note, art_note, notes,
			location, int_ext, day_night, estimated_duration_min,
			light_setup, camera_setup, art_setup, is_pinned, fixed_start_min, setup_duration_min)
		VALUES ($1,
			COALESCE((SELECT MAX(position) + 1 FROM shots WHERE shot_plan_id = $1), 0),
			$2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
		RETURNING id`
	var id int64
	err := r.pool.QueryRow(ctx, query,
		planID, in.SceneNo, actors, in.ScriptText, in.Description,
		in.LightNote, in.CameraNote, in.ArtNote, in.Notes,
		in.Location, in.IntExt, in.DayNight, duration,
		in.LightSetup, in.CameraSetup, in.ArtSetup, pinned, in.FixedStartMin, in.SetupDurationMin,
	).Scan(&id)
	if err != nil {
		return 0, err
	}
	return id, nil
}

func (r *shotPlanRepository) UpdateShot(ctx context.Context, planID, shotID, authorID int64, in model.ShotInput) error {
	if err := r.OwnsPlan(ctx, planID, authorID); err != nil {
		return err
	}

	// Динамический частичный апдейт: обновляем только переданные поля (PATCH).
	set := make([]string, 0, 17)
	args := make([]interface{}, 0, 19)
	idx := 1
	add := func(col string, val interface{}) {
		set = append(set, col+" = $"+strconv.Itoa(idx))
		args = append(args, val)
		idx++
	}

	if in.SceneNo != nil {
		add("scene_no", in.SceneNo)
	}
	if in.Actors != nil {
		add("actors", in.Actors)
	}
	if in.ScriptText != nil {
		add("script_text", in.ScriptText)
	}
	if in.Description != nil {
		add("description", in.Description)
	}
	if in.LightNote != nil {
		add("light_note", in.LightNote)
	}
	if in.CameraNote != nil {
		add("camera_note", in.CameraNote)
	}
	if in.ArtNote != nil {
		add("art_note", in.ArtNote)
	}
	if in.Notes != nil {
		add("notes", in.Notes)
	}
	if in.Location != nil {
		add("location", in.Location)
	}
	if in.IntExt != nil {
		add("int_ext", in.IntExt)
	}
	if in.DayNight != nil {
		add("day_night", in.DayNight)
	}
	if in.EstimatedDurationMin != nil {
		add("estimated_duration_min", in.EstimatedDurationMin)
	}
	if in.SetupDurationMin != nil {
		add("setup_duration_min", in.SetupDurationMin)
	}
	if in.LightSetup != nil {
		add("light_setup", in.LightSetup)
	}
	if in.CameraSetup != nil {
		add("camera_setup", in.CameraSetup)
	}
	if in.ArtSetup != nil {
		add("art_setup", in.ArtSetup)
	}
	if in.IsPinned != nil {
		add("is_pinned", in.IsPinned)
	}
	if in.FixedStartMin != nil {
		add("fixed_start_min", in.FixedStartMin)
	}

	if len(set) == 0 {
		return nil // нечего обновлять
	}

	query := "UPDATE shots SET " + strings.Join(set, ", ") +
		fmt.Sprintf(" WHERE id = $%d AND shot_plan_id = $%d", idx, idx+1)
	args = append(args, shotID, planID)

	res, err := r.pool.Exec(ctx, query, args...)
	if err != nil {
		return err
	}
	if res.RowsAffected() == 0 {
		return ErrShotNotFound
	}
	return nil
}

func (r *shotPlanRepository) DeleteShot(ctx context.Context, planID, shotID, authorID int64) error {
	if err := r.OwnsPlan(ctx, planID, authorID); err != nil {
		return err
	}
	res, err := r.pool.Exec(ctx,
		`DELETE FROM shots WHERE id = $1 AND shot_plan_id = $2`, shotID, planID)
	if err != nil {
		return err
	}
	if res.RowsAffected() == 0 {
		return ErrShotNotFound
	}
	return nil
}

func (r *shotPlanRepository) ReorderShots(ctx context.Context, planID, authorID int64, shotIDs []int64) error {
	if err := r.OwnsPlan(ctx, planID, authorID); err != nil {
		return err
	}

	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	for pos, shotID := range shotIDs {
		if _, err := tx.Exec(ctx,
			`UPDATE shots SET position = $1 WHERE id = $2 AND shot_plan_id = $3`,
			pos, shotID, planID); err != nil {
			return err
		}
	}
	return tx.Commit(ctx)
}

func (r *shotPlanRepository) UpdateStoryboardURL(ctx context.Context, planID, shotID, authorID int64, url string) error {
	if err := r.OwnsPlan(ctx, planID, authorID); err != nil {
		return err
	}
	res, err := r.pool.Exec(ctx,
		`UPDATE shots SET storyboard_url = $1 WHERE id = $2 AND shot_plan_id = $3`,
		url, shotID, planID)
	if err != nil {
		return err
	}
	if res.RowsAffected() == 0 {
		return ErrShotNotFound
	}
	return nil
}
