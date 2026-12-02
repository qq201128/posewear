<template>
  <div class="gva-table-box login-settings" v-loading="loading">
    <h2>登录设置</h2>
    <p>保留用户名密码登录，并可启用 Linux DO 授权登录与账号绑定。</p>
    <el-alert v-if="error" :title="error" type="error" :closable="false" show-icon />
    <el-form v-if="loaded" :model="form" label-position="top" @submit.prevent="save">
      <el-form-item label="Linux DO 授权登录"><el-switch v-model="form.enabled" :disabled="saving" /></el-form-item>
      <el-form-item label="Client ID"><el-input v-model="form.clientId" maxlength="256" autocomplete="off" :disabled="saving" /></el-form-item>
      <el-form-item label="Client Secret">
        <el-input v-model="form.clientSecret" type="password" show-password maxlength="4096" autocomplete="new-password" :disabled="saving" :placeholder="hasSecret ? '已配置，留空保留原密钥' : '请输入 Client Secret'" />
      </el-form-item>
      <el-form-item label="授权回调地址"><el-input :model-value="callbackUrl" readonly /><p class="hint">将此地址原样填写到 Linux DO Connect 应用的回调地址中。</p></el-form-item>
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
const form = reactive({enabled: false, clientId: '', clientSecret: '', revision: 0})
const loading = ref(false), saving = ref(false), loaded = ref(false), error = ref(''), hasSecret = ref(false), callbackUrl = ref('')
function apply(data) {
  Object.assign(form, {enabled: data.enabled, clientId: data.clientId, clientSecret: '', revision: data.revision})
  hasSecret.value = data.hasClientSecret; callbackUrl.value = data.callbackUrl
}
async function load() {
  loading.value = true; error.value = ''; loaded.value = false
  try {apply(await api('/login-providers/linuxdo')); loaded.value = true}
  catch (failure) {error.value = failure.message}
  finally {loading.value = false}
}
async function save() {
  if (saving.value) return
  saving.value = true; error.value = ''
  try {apply(await api('/login-providers/linuxdo', 'put', {...form})); ElMessage.success('配置已保存')}
  catch (failure) {error.value = failure.message}
  finally {form.clientSecret = ''; saving.value = false}
}
onMounted(load)
</script>
<style scoped>
.login-settings { max-width: 760px; }
h2 { margin: 0 0 12px; font-size: 20px; }
p { color: var(--el-text-color-secondary); line-height: 1.6; overflow-wrap: anywhere; }
.el-form { margin-top: 24px; }
.hint { margin: 8px 0 0; font-size: 13px; }
</style>
