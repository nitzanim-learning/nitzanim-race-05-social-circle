import {defineConfig} from '@playwright/test';

const live = process.env.TEST_BASE_URL;
const port = 8875;
export default defineConfig({
  testDir:'./tests/e2e',
  timeout:25_000,
  fullyParallel:true,
  reporter:process.env.CI ? [['dot'], ['html',{open:'never'}]] : 'list',
  use:{baseURL:live || `http://127.0.0.1:${port}`, trace:'retain-on-failure',
       launchOptions:process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH} : {}},
  projects:[
    {name:'375-mobile', use:{viewport:{width:375,height:812}, hasTouch:true, isMobile:true}},
    {name:'1440-desktop', use:{viewport:{width:1440,height:960}}}
  ],
  webServer:live ? undefined : {command:`python3 -m http.server ${port} --bind 127.0.0.1 --directory ${process.env.TEST_DIST ? 'dist' : '.'}`, url:`http://127.0.0.1:${port}`, reuseExistingServer:!process.env.CI}
});
