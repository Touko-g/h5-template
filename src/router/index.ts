import { createRouter, createWebHashHistory } from 'vue-router'
import HomePage from '@/pages/HomePage.vue'
import { closeWebview } from '@/utils/webview'

const APP_NAME = 'H5 模板'

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    {
      path: '/',
      name: 'home',
      component: HomePage,
      meta: { title: APP_NAME },
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: '/',
    },
  ],
})

router.beforeEach((to) => {
  document.title = typeof to.meta.title === 'string' ? to.meta.title : APP_NAME
})

const originalGo = router.go.bind(router)
router.go = (delta = 0): void => {
  const state = history.state as { back?: string } | null
  if (delta === -1 && !state?.back) {
    closeWebview()
    return
  }
  originalGo(delta)
}

export default router
