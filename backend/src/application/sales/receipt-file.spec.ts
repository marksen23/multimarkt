import { BadRequestException } from '@nestjs/common';
import sharp from 'sharp';
import { prepareReceipt } from './receipt-file';

const latin1 = (name: string) => Buffer.from(name, 'utf8').toString('latin1');

describe('prepareReceipt', () => {
  it('keeps a PDF as it is', async () => {
    const pdf = Buffer.from('%PDF-1.4 test');
    expect(await prepareReceipt(pdf, latin1('Rechnung März.PDF'))).toEqual({
      filename: 'Rechnung März.pdf',
      mimeType: 'application/pdf',
      content: pdf,
    });
  });

  it('turns a photo into a smaller JPEG without metadata', async () => {
    const photo = await sharp({ create: { width: 3000, height: 1500, channels: 3, background: '#fff' } })
      .withExif({ IFD0: { Copyright: 'geheim' } })
      .png()
      .toBuffer();
    const file = await prepareReceipt(photo, 'bon.png');
    const meta = await sharp(file.content).metadata();
    expect(file).toMatchObject({ filename: 'bon.jpg', mimeType: 'image/jpeg' });
    expect([meta.format, meta.width, meta.height, meta.exif]).toEqual(['jpeg', 2000, 1000, undefined]);
  });

  it('strips path characters from the name', async () => {
    expect((await prepareReceipt(Buffer.from('%PDF-'), '../a"b')).filename).not.toMatch(/["/]/);
  });

  it.each(['<html><script>1</script></html>', '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>', ''])(
    'rejects other content: %s',
    async (content) => {
      await expect(prepareReceipt(Buffer.from(content), 'beleg.pdf')).rejects.toBeInstanceOf(BadRequestException);
    },
  );
});
