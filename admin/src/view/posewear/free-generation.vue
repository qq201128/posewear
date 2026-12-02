<template>
  <div class="gva-table-box free-generation" v-loading="loading">
    <h2>每日免费生图</h2>
    <p>每个已登录网站账号独立领取额度，成功生成一张图片扣一次。北京时间每天零点重置，未用次数不累计。</p>
    <el-alert v-if="error" :title="error" type="error" :closable="false" show-icon />
    <el-form v-if="loaded" :model="form" label-position="top" @submit.prevent="save">
      <el-form-item label="启用免费生图"><el-switch v-model="form.enabled" :disabled="saving" /></el-form-item>
      <el-form-item label="Base URL"><el-input v-model="form.baseUrl" maxlength="2048" placeholder="https://api.example.com/v1" :disabled="saving" /></el-form-item>
      <el-form-item label="API Key">
        <el-input v-model="form.key" type="password" show-password maxlength="8192" autocomplete="new-password" :disabled="saving" :placeholder="hasKey ? '已配置，留空保留原密钥' : '请输入 API Key'" />
        <p class="hint">密钥加密保存，仅服务端调用，不会发送给网站用户。</p>
      </el-form-item>
      <el-form-item label="模型"><el-input v-model="form.model" maxlength="200" placeholder="gpt-image-1" :disabled="saving" /></el-form-item>
      <el-form-item label="参考图接口协议">
        <el-select v-model="form.protocol" :disabled="saving">
          <el-option label="images/edits · multipart（OpenAI 兼容）" value="edits" />
          <el-option label="images/generations · JSON 多图" value="json" />
        </el-select>
        <p class="hint">没有参考图时使用 images/generations，每个请求固定生成一张。</p>
      </el-form-item>
      <el-form-item v-if="form.protocol === 'edits'" label="图片字段名">
        <el-select v-model="form.imageField" :disabled="saving"><el-option label="image[]（官方、多图）" value="image[]" /><el-option label="image（部分中转）" value="image" /></el-select>
      </el-form-item>
      <el-form-item label="每个账号每日免费次数"><el-input-number v-model="form.dailyLimit" :min="0" :max="10000" :precision="0" :disabled="saving" /><p class="hint">启用时必须大于 0。调整次数不会清空当天已用额度；失败或超时不扣次数。</p></el-form-item>
      <el-button type="primary" native-type="submit" :loading="saving">保存配置</el-button>
      <el-button :disabled="saving" @click="load">重新加载</el-button>
    </el-form>
    <el-button v-else-if="!loading" @click="load">重新加载</el-button>
  </div>
</template>
<script setup>
import {onMounted, reactive, ref} from 'vue'
import {ElMessage} from 'element-plus'
import {api} from '@/api/posewear'
const form = reactive({enabled: false, baseUrl: '', key: '', model: '', protocol: 'edits', imageField: 'image[]', dailyLimit: 0, revision: 0})
const loading = ref(false), saving = ref(false), loaded = ref(false), error = ref(''), hasKey = ref(false)
function apply(data) {
  const {hasKey: configured, ...settings} = data
  Object.assign(form, settings, {key: ''}); hasKey.value = configured
}
async function load() {
  loading.value = true; loaded.value = false; error.value = ''
  try {apply(await api('/free-generation/settings')); loaded.value = true}
  catch (failure) {error.value = failure.message}
  finally {loading.value = false}
}
async function save() {
  if (saving.value) return
  if (form.enabled && (!form.baseUrl.trim() || !form.model.trim() || (!form.key.trim() && !hasKey.value) || !form.dailyLimit)) {
    error.value = '启用前请填写有效地址、密钥、模型及每日次数'; return
  }
  saving.value = true; error.value = ''
  try {apply(await api('/free-generation/settings', 'put', {...form})); ElMessage.success('配置已保存')}
  catch (failure) {error.value = failure.message}
  finally {form.key = ''; saving.value = false}
}
onMounted(load)
</script>
<style scoped>
.free-generation { max-width: 760px; }
h2 { margin: 0 0 12px; font-size: 20px; }
p { color: var(--el-text-color-secondary); line-height: 1.6; overflow-wrap: anywhere; }
.el-form { margin-top: 24px; }
.el-select { width: 100%; }
.hint { margin: 8px 0 0; font-size: 13px; width: 100%; }
</style>
