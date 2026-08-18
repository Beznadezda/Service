package handler

import (
	"net/http"
	"strconv"

	"github.com/Inc-Tarelka/api/internal/model"
	"github.com/Inc-Tarelka/api/internal/service"
	"github.com/gin-gonic/gin"
)

type ShotPlanHandler struct {
	svc service.ShotPlanService
}

func NewShotPlanHandler(svc service.ShotPlanService) *ShotPlanHandler {
	return &ShotPlanHandler{svc: svc}
}

// currentUserID достаёт id пользователя из контекста (устанавливается authMiddleware).
func currentUserID(c *gin.Context) (int64, bool) {
	uid, exists := c.Get("user_id")
	if !exists {
		return 0, false
	}
	id, ok := uid.(int64)
	return id, ok
}

// requestBase восстанавливает базовый URL запроса с учётом прокси (Traefik).
func requestBase(c *gin.Context) string {
	scheme := c.GetHeader("X-Forwarded-Proto")
	if scheme == "" {
		if c.Request.TLS != nil {
			scheme = "https"
		} else {
			scheme = "http"
		}
	}
	host := c.GetHeader("X-Forwarded-Host")
	if host == "" {
		host = c.Request.Host
	}
	return scheme + "://" + host
}

// respondShotPlanErr переводит строковые коды сервиса в HTTP-ответы.
func respondShotPlanErr(c *gin.Context, err error) {
	switch err.Error() {
	case "shot plan not found", "shot not found":
		c.JSON(http.StatusNotFound, model.ErrorResponse{Error: "not_found"})
	case "storage not configured":
		c.JSON(http.StatusInternalServerError, model.ErrorResponse{Error: "storage_not_configured"})
	case "unsupported image type":
		c.JSON(http.StatusUnsupportedMediaType, model.ErrorResponse{Error: "unsupported_image_type"})
	case "file too large":
		c.JSON(http.StatusRequestEntityTooLarge, model.ErrorResponse{Error: "file_too_large"})
	case "title is required":
		c.JSON(http.StatusBadRequest, model.ErrorResponse{Error: "validation_error", Message: err.Error()})
	default:
		c.JSON(http.StatusInternalServerError, model.ErrorResponse{Error: "internal_error", Message: err.Error()})
	}
}

// CreateShotPlan godoc
// @Summary Создать шот-план
// @Tags shot-plans
// @Produce json
// @Security BearerAuth
// @Param payload body model.ShotPlanInput true "Данные плана"
// @Success 200 {object} model.SuccessResponse
// @Router /shot-plans [post]
func (h *ShotPlanHandler) CreateShotPlan(c *gin.Context) {
	authorID, ok := currentUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, model.ErrorResponse{Error: "unauthorized"})
		return
	}
	var req model.ShotPlanInput
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, model.ErrorResponse{Error: "invalid_request", Message: err.Error()})
		return
	}
	id, err := h.svc.CreatePlan(c.Request.Context(), authorID, req)
	if err != nil {
		respondShotPlanErr(c, err)
		return
	}
	c.JSON(http.StatusOK, model.SuccessResponse{Success: true, Data: gin.H{"id": id}})
}

// ListShotPlans godoc
// @Summary Список моих шот-планов
// @Tags shot-plans
// @Produce json
// @Security BearerAuth
// @Success 200 {array} model.ShotPlan
// @Router /shot-plans [get]
func (h *ShotPlanHandler) ListShotPlans(c *gin.Context) {
	authorID, ok := currentUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, model.ErrorResponse{Error: "unauthorized"})
		return
	}
	plans, err := h.svc.ListPlans(c.Request.Context(), authorID)
	if err != nil {
		respondShotPlanErr(c, err)
		return
	}
	c.JSON(http.StatusOK, plans)
}

// GetShotPlan godoc
// @Summary Получить шот-план с кадрами
// @Tags shot-plans
// @Produce json
// @Security BearerAuth
// @Param id path int true "ID плана"
// @Success 200 {object} model.ShotPlan
// @Router /shot-plans/{id} [get]
func (h *ShotPlanHandler) GetShotPlan(c *gin.Context) {
	authorID, ok := currentUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, model.ErrorResponse{Error: "unauthorized"})
		return
	}
	planID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, model.ErrorResponse{Error: "invalid_id"})
		return
	}
	plan, err := h.svc.GetPlan(c.Request.Context(), planID, authorID)
	if err != nil {
		respondShotPlanErr(c, err)
		return
	}
	c.JSON(http.StatusOK, plan)
}

// UpdateShotPlan godoc
// @Summary Обновить шот-план
// @Tags shot-plans
// @Produce json
// @Security BearerAuth
// @Param id path int true "ID плана"
// @Param payload body model.ShotPlanInput true "Данные плана"
// @Success 200 {object} model.SuccessResponse
// @Router /shot-plans/{id} [put]
func (h *ShotPlanHandler) UpdateShotPlan(c *gin.Context) {
	authorID, ok := currentUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, model.ErrorResponse{Error: "unauthorized"})
		return
	}
	planID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, model.ErrorResponse{Error: "invalid_id"})
		return
	}
	var req model.ShotPlanInput
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, model.ErrorResponse{Error: "invalid_request", Message: err.Error()})
		return
	}
	if err := h.svc.UpdatePlan(c.Request.Context(), planID, authorID, req); err != nil {
		respondShotPlanErr(c, err)
		return
	}
	c.JSON(http.StatusOK, model.SuccessResponse{Success: true})
}

// DeleteShotPlan godoc
// @Summary Удалить шот-план (soft delete)
// @Tags shot-plans
// @Produce json
// @Security BearerAuth
// @Param id path int true "ID плана"
// @Success 200 {object} model.SuccessResponse
// @Router /shot-plans/{id} [delete]
func (h *ShotPlanHandler) DeleteShotPlan(c *gin.Context) {
	authorID, ok := currentUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, model.ErrorResponse{Error: "unauthorized"})
		return
	}
	planID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, model.ErrorResponse{Error: "invalid_id"})
		return
	}
	if err := h.svc.DeletePlan(c.Request.Context(), planID, authorID); err != nil {
		respondShotPlanErr(c, err)
		return
	}
	c.JSON(http.StatusOK, model.SuccessResponse{Success: true})
}

// CreateShot godoc
// @Summary Добавить кадр в план
// @Tags shot-plans
// @Produce json
// @Security BearerAuth
// @Param id path int true "ID плана"
// @Param payload body model.ShotInput true "Данные кадра"
// @Success 200 {object} model.SuccessResponse
// @Router /shot-plans/{id}/shots [post]
func (h *ShotPlanHandler) CreateShot(c *gin.Context) {
	authorID, ok := currentUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, model.ErrorResponse{Error: "unauthorized"})
		return
	}
	planID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, model.ErrorResponse{Error: "invalid_id"})
		return
	}
	var req model.ShotInput
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, model.ErrorResponse{Error: "invalid_request", Message: err.Error()})
		return
	}
	id, err := h.svc.CreateShot(c.Request.Context(), planID, authorID, req)
	if err != nil {
		respondShotPlanErr(c, err)
		return
	}
	c.JSON(http.StatusOK, model.SuccessResponse{Success: true, Data: gin.H{"id": id}})
}

// UpdateShot godoc
// @Summary Обновить кадр (частично)
// @Tags shot-plans
// @Produce json
// @Security BearerAuth
// @Param id path int true "ID плана"
// @Param shotId path int true "ID кадра"
// @Param payload body model.ShotInput true "Поля кадра"
// @Success 200 {object} model.SuccessResponse
// @Router /shot-plans/{id}/shots/{shotId} [patch]
func (h *ShotPlanHandler) UpdateShot(c *gin.Context) {
	authorID, ok := currentUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, model.ErrorResponse{Error: "unauthorized"})
		return
	}
	planID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, model.ErrorResponse{Error: "invalid_id"})
		return
	}
	shotID, err := strconv.ParseInt(c.Param("shotId"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, model.ErrorResponse{Error: "invalid_id"})
		return
	}
	var req model.ShotInput
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, model.ErrorResponse{Error: "invalid_request", Message: err.Error()})
		return
	}
	if err := h.svc.UpdateShot(c.Request.Context(), planID, shotID, authorID, req); err != nil {
		respondShotPlanErr(c, err)
		return
	}
	c.JSON(http.StatusOK, model.SuccessResponse{Success: true})
}

// DeleteShot godoc
// @Summary Удалить кадр
// @Tags shot-plans
// @Produce json
// @Security BearerAuth
// @Param id path int true "ID плана"
// @Param shotId path int true "ID кадра"
// @Success 200 {object} model.SuccessResponse
// @Router /shot-plans/{id}/shots/{shotId} [delete]
func (h *ShotPlanHandler) DeleteShot(c *gin.Context) {
	authorID, ok := currentUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, model.ErrorResponse{Error: "unauthorized"})
		return
	}
	planID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, model.ErrorResponse{Error: "invalid_id"})
		return
	}
	shotID, err := strconv.ParseInt(c.Param("shotId"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, model.ErrorResponse{Error: "invalid_id"})
		return
	}
	if err := h.svc.DeleteShot(c.Request.Context(), planID, shotID, authorID); err != nil {
		respondShotPlanErr(c, err)
		return
	}
	c.JSON(http.StatusOK, model.SuccessResponse{Success: true})
}

// ReorderShots godoc
// @Summary Переставить кадры (новый порядок)
// @Tags shot-plans
// @Produce json
// @Security BearerAuth
// @Param id path int true "ID плана"
// @Param payload body model.ReorderShotsRequest true "Порядок кадров"
// @Success 200 {object} model.SuccessResponse
// @Router /shot-plans/{id}/shots/reorder [put]
func (h *ShotPlanHandler) ReorderShots(c *gin.Context) {
	authorID, ok := currentUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, model.ErrorResponse{Error: "unauthorized"})
		return
	}
	planID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, model.ErrorResponse{Error: "invalid_id"})
		return
	}
	var req model.ReorderShotsRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, model.ErrorResponse{Error: "invalid_request", Message: err.Error()})
		return
	}
	if err := h.svc.ReorderShots(c.Request.Context(), planID, authorID, req.ShotIDs); err != nil {
		respondShotPlanErr(c, err)
		return
	}
	c.JSON(http.StatusOK, model.SuccessResponse{Success: true})
}

// PresignStoryboard godoc
// @Summary Presigned URL для загрузки раскадровки кадра
// @Tags shot-plans
// @Produce json
// @Security BearerAuth
// @Param id path int true "ID плана"
// @Param shotId path int true "ID кадра"
// @Param payload body model.PresignUploadRequest true "Content-Type файла"
// @Success 200 {object} model.PresignUploadResponse
// @Router /shot-plans/{id}/shots/{shotId}/storyboard/presign [post]
func (h *ShotPlanHandler) PresignStoryboard(c *gin.Context) {
	authorID, ok := currentUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, model.ErrorResponse{Error: "unauthorized"})
		return
	}
	planID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, model.ErrorResponse{Error: "invalid_id"})
		return
	}
	shotID, err := strconv.ParseInt(c.Param("shotId"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, model.ErrorResponse{Error: "invalid_id"})
		return
	}
	var req model.PresignUploadRequest
	if err := c.ShouldBindJSON(&req); err != nil || req.ContentType == "" {
		c.JSON(http.StatusBadRequest, model.ErrorResponse{Error: "invalid_request"})
		return
	}
	key, url, headers, err := h.svc.PresignStoryboard(c.Request.Context(), planID, shotID, authorID, req.ContentType)
	if err != nil {
		respondShotPlanErr(c, err)
		return
	}
	c.JSON(http.StatusOK, model.PresignUploadResponse{Key: key, UploadURL: url, Headers: headers})
}

// ConfirmStoryboard godoc
// @Summary Подтвердить загрузку раскадровки
// @Tags shot-plans
// @Produce json
// @Security BearerAuth
// @Param id path int true "ID плана"
// @Param shotId path int true "ID кадра"
// @Param payload body model.ConfirmLogoUploadRequest true "Ключ объекта"
// @Success 200 {object} model.StoryboardConfirmResponse
// @Router /shot-plans/{id}/shots/{shotId}/storyboard/confirm [post]
func (h *ShotPlanHandler) ConfirmStoryboard(c *gin.Context) {
	authorID, ok := currentUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, model.ErrorResponse{Error: "unauthorized"})
		return
	}
	planID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, model.ErrorResponse{Error: "invalid_id"})
		return
	}
	shotID, err := strconv.ParseInt(c.Param("shotId"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, model.ErrorResponse{Error: "invalid_id"})
		return
	}
	var req model.ConfirmLogoUploadRequest
	if err := c.ShouldBindJSON(&req); err != nil || req.Key == "" {
		c.JSON(http.StatusBadRequest, model.ErrorResponse{Error: "invalid_request"})
		return
	}
	url, err := h.svc.ConfirmStoryboard(c.Request.Context(), planID, shotID, authorID, req.Key, req.MimeType)
	if err != nil {
		respondShotPlanErr(c, err)
		return
	}
	c.JSON(http.StatusOK, model.StoryboardConfirmResponse{StoryboardURL: url})
}

// UploadStoryboard godoc
// @Summary Загрузить раскадровку кадра (файл прямо на сервер)
// @Tags shot-plans
// @Accept multipart/form-data
// @Produce json
// @Security BearerAuth
// @Param id path int true "ID плана"
// @Param shotId path int true "ID кадра"
// @Param file formData file true "Изображение (jpeg/png/webp), до 10 МБ"
// @Success 200 {object} model.StoryboardConfirmResponse
// @Router /shot-plans/{id}/shots/{shotId}/storyboard [post]
func (h *ShotPlanHandler) UploadStoryboard(c *gin.Context) {
	authorID, ok := currentUserID(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, model.ErrorResponse{Error: "unauthorized"})
		return
	}
	planID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, model.ErrorResponse{Error: "invalid_id"})
		return
	}
	shotID, err := strconv.ParseInt(c.Param("shotId"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, model.ErrorResponse{Error: "invalid_id"})
		return
	}
	header, err := c.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, model.ErrorResponse{Error: "invalid_request", Message: "file is required"})
		return
	}
	f, err := header.Open()
	if err != nil {
		c.JSON(http.StatusInternalServerError, model.ErrorResponse{Error: "internal_error", Message: err.Error()})
		return
	}
	defer f.Close()

	url, err := h.svc.SaveStoryboard(
		c.Request.Context(),
		planID, shotID, authorID,
		f, header.Size, header.Header.Get("Content-Type"), requestBase(c),
	)
	if err != nil {
		respondShotPlanErr(c, err)
		return
	}
	c.JSON(http.StatusOK, model.StoryboardConfirmResponse{StoryboardURL: url})
}
