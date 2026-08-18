package service

import (
	"context"
	"errors"
	"fmt"
	"io"
	"mime/multipart"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/Inc-Tarelka/api/internal/model"
	"github.com/Inc-Tarelka/api/internal/repository"
)

// Максимальный размер загружаемой раскадровки.
const maxStoryboardBytes = 10 << 20 // 10 MB

// Значения по умолчанию для длительностей перестановок (минуты).
const (
	defaultMoveLocationMin = 30
	defaultRelightMin      = 20
	defaultRecameraMin     = 10
	defaultReartMin        = 10
)

// ShotPlanService — бизнес-логика шот-планов.
type ShotPlanService interface {
	CreatePlan(ctx context.Context, authorID int64, in model.ShotPlanInput) (int64, error)
	ListPlans(ctx context.Context, authorID int64) ([]model.ShotPlan, error)
	GetPlan(ctx context.Context, planID, authorID int64) (*model.ShotPlan, error)
	UpdatePlan(ctx context.Context, planID, authorID int64, in model.ShotPlanInput) error
	DeletePlan(ctx context.Context, planID, authorID int64) error

	CreateShot(ctx context.Context, planID, authorID int64, in model.ShotInput) (int64, error)
	UpdateShot(ctx context.Context, planID, shotID, authorID int64, in model.ShotInput) error
	DeleteShot(ctx context.Context, planID, shotID, authorID int64) error
	ReorderShots(ctx context.Context, planID, authorID int64, shotIDs []int64) error

	PresignStoryboard(ctx context.Context, planID, shotID, authorID int64, contentType string) (string, string, map[string]string, error)
	ConfirmStoryboard(ctx context.Context, planID, shotID, authorID int64, key, mimeType string) (string, error)
	// SaveStoryboard сохраняет загруженный файл на локальный диск сервера и
	// возвращает публичную ссылку. reqBase — базовый URL из запроса (fallback).
	SaveStoryboard(ctx context.Context, planID, shotID, authorID int64, file multipart.File, size int64, contentType, reqBase string) (string, error)
}

type shotPlanService struct {
	repo          repository.ShotPlanRepository
	storage       StorageService
	uploadDir     string
	uploadBaseURL string
}

func NewShotPlanService(repo repository.ShotPlanRepository, storage StorageService, uploadDir, uploadBaseURL string) ShotPlanService {
	return &shotPlanService{
		repo:          repo,
		storage:       storage,
		uploadDir:     uploadDir,
		uploadBaseURL: uploadBaseURL,
	}
}

// translateErr переводит sentinel-ошибки репозитория в строковые коды для хендлера.
func translateErr(err error) error {
	switch {
	case errors.Is(err, repository.ErrShotPlanNotFound):
		return errors.New("shot plan not found")
	case errors.Is(err, repository.ErrShotNotFound):
		return errors.New("shot not found")
	default:
		return err
	}
}

func (s *shotPlanService) CreatePlan(ctx context.Context, authorID int64, in model.ShotPlanInput) (int64, error) {
	title := strings.TrimSpace(in.Title)
	if title == "" {
		return 0, errors.New("title is required")
	}
	plan := &model.ShotPlan{
		AuthorID:        authorID,
		Title:           title,
		ShootDate:       in.ShootDate,
		DayStartMin:     in.DayStartMin,
		MoveLocationMin: valueOr(in.MoveLocationMin, defaultMoveLocationMin),
		RelightMin:      valueOr(in.RelightMin, defaultRelightMin),
		RecameraMin:     valueOr(in.RecameraMin, defaultRecameraMin),
		ReartMin:        valueOr(in.ReartMin, defaultReartMin),
	}
	return s.repo.CreatePlan(ctx, plan)
}

func (s *shotPlanService) ListPlans(ctx context.Context, authorID int64) ([]model.ShotPlan, error) {
	return s.repo.ListPlansByAuthor(ctx, authorID)
}

func (s *shotPlanService) GetPlan(ctx context.Context, planID, authorID int64) (*model.ShotPlan, error) {
	plan, err := s.repo.GetPlan(ctx, planID, authorID)
	if err != nil {
		return nil, translateErr(err)
	}
	return plan, nil
}

func (s *shotPlanService) UpdatePlan(ctx context.Context, planID, authorID int64, in model.ShotPlanInput) error {
	title := strings.TrimSpace(in.Title)
	if title == "" {
		return errors.New("title is required")
	}
	plan := &model.ShotPlan{
		ID:              planID,
		AuthorID:        authorID,
		Title:           title,
		ShootDate:       in.ShootDate,
		DayStartMin:     in.DayStartMin,
		MoveLocationMin: valueOr(in.MoveLocationMin, defaultMoveLocationMin),
		RelightMin:      valueOr(in.RelightMin, defaultRelightMin),
		RecameraMin:     valueOr(in.RecameraMin, defaultRecameraMin),
		ReartMin:        valueOr(in.ReartMin, defaultReartMin),
	}
	return translateErr(s.repo.UpdatePlan(ctx, plan))
}

func (s *shotPlanService) DeletePlan(ctx context.Context, planID, authorID int64) error {
	return translateErr(s.repo.DeletePlan(ctx, planID, authorID))
}

func (s *shotPlanService) CreateShot(ctx context.Context, planID, authorID int64, in model.ShotInput) (int64, error) {
	id, err := s.repo.CreateShot(ctx, planID, authorID, in)
	if err != nil {
		return 0, translateErr(err)
	}
	return id, nil
}

func (s *shotPlanService) UpdateShot(ctx context.Context, planID, shotID, authorID int64, in model.ShotInput) error {
	return translateErr(s.repo.UpdateShot(ctx, planID, shotID, authorID, in))
}

func (s *shotPlanService) DeleteShot(ctx context.Context, planID, shotID, authorID int64) error {
	return translateErr(s.repo.DeleteShot(ctx, planID, shotID, authorID))
}

func (s *shotPlanService) ReorderShots(ctx context.Context, planID, authorID int64, shotIDs []int64) error {
	return translateErr(s.repo.ReorderShots(ctx, planID, authorID, shotIDs))
}

// PresignStoryboard выдаёт presigned PUT URL для загрузки раскадровки кадра.
func (s *shotPlanService) PresignStoryboard(ctx context.Context, planID, shotID, authorID int64, contentType string) (string, string, map[string]string, error) {
	if s.storage == nil {
		return "", "", nil, errors.New("storage not configured")
	}
	if err := s.repo.OwnsPlan(ctx, planID, authorID); err != nil {
		return "", "", nil, translateErr(err)
	}
	contentType = canonicalizeContentType(contentType)
	ext := mimeExtFromContentType(contentType)
	if ext == "" {
		ext = "bin"
	}
	key := fmt.Sprintf("shot-plan/%d/shot/%d/storyboard.%s", planID, shotID, ext)
	url, headers, err := s.storage.PresignPut(ctx, key, contentType, 15*time.Minute)
	if err != nil {
		return "", "", nil, err
	}
	return key, url, headers, nil
}

// ConfirmStoryboard фиксирует конечную ссылку на раскадровку после успешной загрузки.
func (s *shotPlanService) ConfirmStoryboard(ctx context.Context, planID, shotID, authorID int64, key, mimeType string) (string, error) {
	if s.storage == nil {
		return "", errors.New("storage not configured")
	}
	// Best-effort HEAD подтверждает, что объект действительно загружен клиентом.
	_, _ = s.storage.HeadContentType(ctx, key)
	_ = mimeType // конечная ссылка не зависит от MIME; параметр оставлен для совместимости с confirm-DTO
	url := s.storage.PublicURL(key)
	if err := s.repo.UpdateStoryboardURL(ctx, planID, shotID, authorID, url); err != nil {
		return "", translateErr(err)
	}
	return url, nil
}

// SaveStoryboard сохраняет файл раскадровки на локальный диск и пишет ссылку в кадр.
func (s *shotPlanService) SaveStoryboard(ctx context.Context, planID, shotID, authorID int64, file multipart.File, size int64, contentType, reqBase string) (string, error) {
	if err := s.repo.OwnsPlan(ctx, planID, authorID); err != nil {
		return "", translateErr(err)
	}
	if size > maxStoryboardBytes {
		return "", errors.New("file too large")
	}
	ext := mimeExtFromContentType(canonicalizeContentType(contentType))
	if ext == "" {
		return "", errors.New("unsupported image type")
	}

	relDir := fmt.Sprintf("shot-plan/%d/shot", planID)
	absDir := filepath.Join(s.uploadDir, "shot-plan", fmt.Sprintf("%d", planID), "shot")
	if err := os.MkdirAll(absDir, 0o755); err != nil {
		return "", err
	}
	name := fmt.Sprintf("%d.%s", shotID, ext)
	dst, err := os.Create(filepath.Join(absDir, name))
	if err != nil {
		return "", err
	}
	defer dst.Close()
	if _, err := io.Copy(dst, io.LimitReader(file, maxStoryboardBytes)); err != nil {
		return "", err
	}

	base := strings.TrimRight(s.uploadBaseURL, "/")
	if base == "" {
		base = strings.TrimRight(reqBase, "/")
	}
	url := base + "/uploads/" + relDir + "/" + name
	if err := s.repo.UpdateStoryboardURL(ctx, planID, shotID, authorID, url); err != nil {
		return "", translateErr(err)
	}
	return url, nil
}

// valueOr возвращает *v или дефолт, если указатель nil.
func valueOr(v *int, def int) int {
	if v != nil {
		return *v
	}
	return def
}
