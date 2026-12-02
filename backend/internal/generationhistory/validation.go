package generationhistory

import "errors"

func blobMarker(value any) bool {
	x, ok := value.(map[string]any)
	if !ok || len(x) != 1 {
		return false
	}
	name, ok := x["$pwHistoryBlob"].(string)
	return ok && imageName.MatchString(name)
}

func validateRecordFields(data map[string]any) error {
	invalid := errors.New("生成参数字段类型无效")
	for _, key := range []string{"prov", "model", "prompt", "orig", "mode", "label"} {
		if value, exists := data[key]; exists && value != nil {
			if _, ok := value.(string); !ok {
				return invalid
			}
		}
	}
	for _, key := range []string{"adult", "neutral"} {
		if value, exists := data[key]; exists {
			if _, ok := value.(bool); !ok {
				return invalid
			}
		}
	}
	if value := data["before"]; value != nil && !blobMarker(value) {
		return invalid
	}
	if !blobMarker(data["after"]) {
		return invalid
	}
	if data["inputs"] == nil {
		return nil
	}
	inputs, ok := data["inputs"].(map[string]any)
	if !ok {
		return invalid
	}
	for _, key := range []string{"persons", "garments", "poses", "exprs", "extraRefs"} {
		value, exists := inputs[key]
		if !exists {
			continue
		}
		refs, ok := value.([]any)
		if !ok || len(refs) > 32 {
			return invalid
		}
		for _, ref := range refs {
			if !validReference(ref) {
				return invalid
			}
		}
	}
	return nil
}

func validReference(value any) bool {
	ref, ok := value.(map[string]any)
	if !ok {
		return false
	}
	for _, key := range []string{"k", "name"} {
		if value, exists := ref[key]; exists {
			if _, ok := value.(string); !ok {
				return false
			}
		}
	}
	if value := ref["blob"]; value != nil && !blobMarker(value) {
		return false
	}
	if value, exists := ref["adult"]; exists {
		if _, ok := value.(bool); !ok {
			return false
		}
	}
	for _, key := range []string{"ai", "w", "h"} {
		if value, exists := ref[key]; exists {
			n, ok := value.(float64)
			if !ok || n < 0 || n > 100_000_000 {
				return false
			}
		}
	}
	return true
}
