import { Module } from '@nestjs/common';
import { PushNoticeProcessor } from './push-notice.processor';
import { PushModule } from './push.module';

/** Consumer. Läuft im Web-Prozess und bleibt im optionalen Worker registriert. */
@Module({
  imports: [PushModule],
  providers: [PushNoticeProcessor],
})
export class PushWorkerModule {}
