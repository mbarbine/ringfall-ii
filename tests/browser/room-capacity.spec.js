// tests/browser/room-capacity.spec.js
import {test,expect} from '@playwright/test';

// Invites and rotating tickets must not be retained in browser artifacts.
test.use({trace:'off',screenshot:'off',deviceScaleFactor:1});

test('Play with friends keeps the selected roster for every private room size',async({page})=>{
  await page.goto('/');
  for(const [kind,count] of [['online-trios',6],['online-royale-3',3],['online-tag',4],['online-royale-5',5],['online',2]]){
    await page.locator('#play-friends').click();
    await page.locator('#friend-kind').selectOption(kind);
    await page.locator('#friend-customize').click();
    await expect(page.locator('#room-size')).toHaveValue(kind);
    await expect(page.locator('#tag-field select:visible')).toHaveCount(count-2);
    await page.locator('#play-friends').click();
    await expect(page.locator('#friend-kind')).toHaveValue(kind);
    await page.locator('#friends-close').click();
  }
});
