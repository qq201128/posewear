package assets

// Adult applies the same established pose policy to line-art and depth variants.
// A missing or false flag cannot make a restricted series/category public.
func Adult(it Item) bool {
	if it["a"] == true || S(it, "a") == "1" {
		return true
	}
	if it["angles"] == nil {
		return false
	}
	return S(it, "line") == "双人互动" || S(it, "line") == "全身·性感" ||
		S(it, "cat") == "挤胸·乳沟" || S(it, "cat") == "性感·大胆"
}
