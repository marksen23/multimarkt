import { Job } from 'bullmq';
import { JobRunRecorder } from '../ops-status/job-run.recorder';
import { MarkdownProcessor } from './markdown.processor';
import { MarkdownService } from './markdown.service';

function processor(runDue: jest.Mock) {
  const runs = { record: jest.fn().mockResolvedValue(undefined) };
  const markdown = { runDue } as unknown as MarkdownService;
  return { processor: new MarkdownProcessor(markdown, runs as unknown as JobRunRecorder), runs };
}

describe('MarkdownProcessor', () => {
  it('records a success and keeps going when the history write is already swallowed', async () => {
    const { processor: worker, runs } = processor(jest.fn().mockResolvedValue(undefined));
    await expect(worker.process({ name: 'tick' } as Job)).resolves.toBeUndefined();
    expect(runs.record).toHaveBeenCalledWith(expect.objectContaining({ jobKey: 'price-markdown', status: 'succeeded' }));
  });

  it('records the failure and still throws so BullMQ can retry', async () => {
    const { processor: worker, runs } = processor(jest.fn().mockRejectedValue(new Error('db weg')));
    await expect(worker.process({ name: 'tick' } as Job)).rejects.toThrow('db weg');
    expect(runs.record).toHaveBeenCalledWith(
      expect.objectContaining({ jobKey: 'price-markdown', status: 'failed', error: 'db weg' }),
    );
  });
});
