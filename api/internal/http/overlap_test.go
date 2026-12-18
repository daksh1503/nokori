package http

import (
	"slices"
	"testing"
	"time"
)

func TestMarkOverlaps(t *testing.T) {
	base := time.Date(2026, 12, 18, 8, 0, 0, 0, time.UTC)
	sh := func(id string, startH, endH int) shiftDTO {
		return shiftDTO{ID: id, StartAt: base.Add(time.Duration(startH) * time.Hour), EndAt: base.Add(time.Duration(endH) * time.Hour), OverlapsWith: []string{}}
	}
	tests := []struct {
		name string
		in   []shiftDTO
		want map[string][]string
	}{
		{"none", []shiftDTO{sh("a", 0, 2), sh("b", 3, 4)}, map[string][]string{"a": {}, "b": {}}},
		{"touching", []shiftDTO{sh("a", 0, 2), sh("b", 2, 4)}, map[string][]string{"a": {}, "b": {}}},
		{"pair", []shiftDTO{sh("a", 0, 3), sh("b", 2, 4)}, map[string][]string{"a": {"b"}, "b": {"a"}}},
		{"one long over two short", []shiftDTO{sh("a", 0, 10), sh("b", 1, 2), sh("c", 5, 6)},
			map[string][]string{"a": {"b", "c"}, "b": {"a"}, "c": {"a"}}},
		{"chain", []shiftDTO{sh("a", 0, 3), sh("b", 2, 5), sh("c", 4, 6)},
			map[string][]string{"a": {"b"}, "b": {"a", "c"}, "c": {"b"}}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			markOverlaps(tt.in)
			for _, d := range tt.in {
				if !slices.Equal(d.OverlapsWith, tt.want[d.ID]) {
					t.Errorf("%s overlaps %v, want %v", d.ID, d.OverlapsWith, tt.want[d.ID])
				}
			}
		})
	}
}
