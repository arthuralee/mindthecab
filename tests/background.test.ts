import {it, expect} from 'vitest';
import {backgroundAtDistance} from '../src/content/background';
import {importCsvRoute} from '../src/import/csvRoute';

it('retains daytime and tunnel background transitions instead of using the final black state', () => {
  const route = importCsvRoute(`Texture.Background(0) day.bmp
Texture.Background(1) black.bmp
With Track
0,.back 0,.sta Origin;0;0.0030;0;-1;1;ats;;30;50
25,.stop 0
75,.back 1
100,.back 0
150,.back 1,.sta End;0.0100;0.0130;0;-1;1;ats;;30;50
175,.stop 0`, {sourceFile:'background.csv',sourceSha256:'fixture',encoding:'utf8',endMeters:200});
  expect(route.backgroundPath).toBe('day.bmp');
  expect(route.pendingBackgrounds?.map(event => [event.positionMeters,event.path])).toEqual([[0,'day.bmp'],[75,'black.bmp'],[100,'day.bmp'],[150,'black.bmp']]);
  const service = {backgroundAssetId:'day',backgroundEvents:route.pendingBackgrounds!.map(event=>({...event,assetId:event.path==='day.bmp'?'day':'black'}))};
  expect([0,74,75,99,100,149,150,175,25].map(distance=>backgroundAtDistance(service,distance))).toEqual(['day','day','black','black','day','day','black','black','day']);
});
it('retains static legacy package background selection', () => {
  expect(backgroundAtDistance({backgroundAssetId:'night'},1234)).toBe('night');
  expect(backgroundAtDistance({},1234)).toBeUndefined();
});
