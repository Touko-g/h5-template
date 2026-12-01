import 'vant/lib/index.css'
import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import './styles/app.less'
import { setupRem } from './utils/rem'
import { initBaseURL } from './utils/request'
import { setupSafeAreaVars } from './utils/safeArea'
import { initToken } from './utils/token'

setupRem()
setupSafeAreaVars()
initToken()
initBaseURL()

createApp(App).use(router).mount('#app')
