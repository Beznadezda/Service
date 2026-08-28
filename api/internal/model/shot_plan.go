package model

import "time"

// ShotPlan — шот-план съёмочного дня (заголовок).
type ShotPlan struct {
	ID       int64  `json:"id" db:"id"`
	AuthorID int64  `json:"authorId" db:"author_id"`
	Title    string `json:"title" db:"title"`
	// ISO date string (YYYY-MM-DD)
	ShootDate *string `json:"shootDate,omitempty" db:"shoot_date"`
	// Call time as minutes from midnight (0..1439)
	DayStartMin *int `json:"dayStartMin,omitempty" db:"day_start_min"`
	// Transition/setup durations in minutes (drive schedule + optimizer weights)
	MoveLocationMin int       `json:"moveLocationMin" db:"move_location_min"`
	RelightMin      int       `json:"relightMin" db:"relight_min"`
	RecameraMin     int       `json:"recameraMin" db:"recamera_min"`
	ReartMin        int       `json:"reartMin" db:"reart_min"`
	CreatedAt       time.Time `json:"createdAt" db:"created_at"`
	// Populated on detail fetch, ordered by position.
	Shots []Shot `json:"shots,omitempty" db:"-"`
}

// Shot — кадр в плане.
type Shot struct {
	ID         int64 `json:"id" db:"id"`
	ShotPlanID int64 `json:"shotPlanId" db:"shot_plan_id"`
	Position   int   `json:"position" db:"position"`
	// 10 обязательных полей ШП
	SceneNo       *string  `json:"sceneNo,omitempty" db:"scene_no"`
	Actors        []string `json:"actors" db:"actors"`
	ScriptText    *string  `json:"scriptText,omitempty" db:"script_text"`
	Description   *string  `json:"description,omitempty" db:"description"`
	StoryboardURL *string  `json:"storyboardUrl,omitempty" db:"storyboard_url"`
	LightNote     *string  `json:"lightNote,omitempty" db:"light_note"`
	CameraNote    *string  `json:"cameraNote,omitempty" db:"camera_note"`
	ArtNote       *string  `json:"artNote,omitempty" db:"art_note"`
	Notes         *string  `json:"notes,omitempty" db:"notes"`
	// Атрибуты оптимизатора
	Location             *string `json:"location,omitempty" db:"location"`
	IntExt               *string `json:"intExt,omitempty" db:"int_ext"`
	DayNight             *string `json:"dayNight,omitempty" db:"day_night"`
	EstimatedDurationMin int     `json:"estimatedDurationMin" db:"estimated_duration_min"`
	SetupDurationMin     *int    `json:"setupDurationMin,omitempty" db:"setup_duration_min"`
	LightSetup           *string `json:"lightSetup,omitempty" db:"light_setup"`
	CameraSetup          *string `json:"cameraSetup,omitempty" db:"camera_setup"`
	ArtSetup             *string `json:"artSetup,omitempty" db:"art_setup"`
	// Якоря
	IsPinned      bool `json:"isPinned" db:"is_pinned"`
	FixedStartMin *int `json:"fixedStartMin,omitempty" db:"fixed_start_min"`
}

// ShotPlanInput — данные для создания/обновления заголовка плана.
type ShotPlanInput struct {
	Title           string  `json:"title"`
	ShootDate       *string `json:"shootDate,omitempty"`
	DayStartMin     *int    `json:"dayStartMin,omitempty"`
	MoveLocationMin *int    `json:"moveLocationMin,omitempty"`
	RelightMin      *int    `json:"relightMin,omitempty"`
	RecameraMin     *int    `json:"recameraMin,omitempty"`
	ReartMin        *int    `json:"reartMin,omitempty"`
}

// ShotInput — данные для создания/обновления кадра (без storyboardUrl —
// он выставляется через presign/confirm).
type ShotInput struct {
	SceneNo              *string  `json:"sceneNo,omitempty"`
	Actors               []string `json:"actors,omitempty"`
	ScriptText           *string  `json:"scriptText,omitempty"`
	Description          *string  `json:"description,omitempty"`
	LightNote            *string  `json:"lightNote,omitempty"`
	CameraNote           *string  `json:"cameraNote,omitempty"`
	ArtNote              *string  `json:"artNote,omitempty"`
	Notes                *string  `json:"notes,omitempty"`
	Location             *string  `json:"location,omitempty"`
	IntExt               *string  `json:"intExt,omitempty"`
	DayNight             *string  `json:"dayNight,omitempty"`
	EstimatedDurationMin *int     `json:"estimatedDurationMin,omitempty"`
	SetupDurationMin     *int     `json:"setupDurationMin,omitempty"`
	LightSetup           *string  `json:"lightSetup,omitempty"`
	CameraSetup          *string  `json:"cameraSetup,omitempty"`
	ArtSetup             *string  `json:"artSetup,omitempty"`
	IsPinned             *bool    `json:"isPinned,omitempty"`
	FixedStartMin        *int     `json:"fixedStartMin,omitempty"`
}

// ReorderShotsRequest — новый порядок кадров (полный список id плана).
type ReorderShotsRequest struct {
	ShotIDs []int64 `json:"shotIds" binding:"required"`
}

// StoryboardConfirmResponse — результат подтверждения загрузки раскадровки.
type StoryboardConfirmResponse struct {
	StoryboardURL string `json:"storyboardUrl"`
}
