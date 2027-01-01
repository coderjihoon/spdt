import assert from "node:assert/strict";
import { test } from "node:test";
import sharp from "sharp";
import { toImageGroups } from "../lib/diagnosis";
import { detailItemsFromApify, detailItemsFromHtml } from "../lib/naver-apify";

const url = "https://smartstore.naver.com/pizookie/products/7452552588";

test("상세 HTML의 글과 이미지를 화면 순서대로 꺼낸다", () => {
  const html = `<!-- 숨김 --><p><b>'첫' 문장 &amp; 안내</b></p><p>\u200b</p><p>둘째 1 < 2</p>
    <img src='data:image/png;base64,AA==' data-src="https://shop-phinf.pstatic.net/a.jpg?a=1&amp;type=w848">
    <script type="text/data" data-x="{&quot;a&quot;}">비노출</script>
    <a href="https://example.com/other"><img src="//shop-phinf.pstatic.net/b.gif"></a>
    <img src="data:image/png;base64,AA=="><p>끝</p>`;
  assert.deepEqual(detailItemsFromHtml(html), [
    { type: "text", text: "'첫' 문장 & 안내\n둘째 1 < 2" },
    { type: "image", url: "https://shop-phinf.pstatic.net/a.jpg?a=1&type=w848", link: null },
    { type: "image", url: "https://shop-phinf.pstatic.net/b.gif", link: "https://example.com/other" },
    { type: "text", text: "끝" },
  ]);
});

test("다른 상품이나 본문 없는 결과는 거절한다", () => {
  assert.throws(() => detailItemsFromApify({ channelProductId: "1", detailContentHtml: "<p>본문</p>" }, url));
  assert.throws(() => detailItemsFromApify({ channelProductId: "7452552588", images: ["https://shop-phinf.pstatic.net/a.jpg"] }, url));
  assert.throws(() => detailItemsFromApify(undefined, url));
  assert.equal(detailItemsFromApify({ channelProductId: "7452552588", productName: "쿠키", salePrice: 5000, discountedSalePrice: 4500, detailContentHtml: "<p>본문</p>" }, url)[1].type === "text", true);
  assert.deepEqual(detailItemsFromApify({ channelProductId: "7452552588", salePrice: 4500, detailContentHtml: "<p>본문</p>" }, url)[0], { type: "text", text: "상품 페이지에 표시된 판매가: 4,500원" });
});

test("긴 이미지 조각은 원본별로 묶이고 이미지가 많으면 3,000px 이하로 나뉜다", async () => {
  const make = (height: number) => sharp({ create: { width: 100, height, channels: 3, background: "white" } }).jpeg().toBuffer();
  const [tall, small] = await Promise.all([make(9000), make(50)]);
  assert.deepEqual((await toImageGroups([tall, small])).map((group) => group.length), [2, 1]);
  const many = await toImageGroups([tall, ...Array<Buffer>(20).fill(small)]);
  assert.equal(many[0].length, 4);
  for (const { source } of many.flat()) assert.ok(((await sharp(Buffer.from(source.data, "base64")).metadata()).height ?? 9999) <= 3000);
});
