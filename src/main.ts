import { bootstrapApplication } from '@angular/platform-browser';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { provideNzI18n, en_US } from 'ng-zorro-antd/i18n';
import {
  AppstoreOutline,
  BranchesOutline,
  HistoryOutline,
  SearchOutline,
  PauseCircleOutline,
  PlayCircleOutline,
  PlusOutline,
  ClockCircleOutline,
  CheckCircleOutline,
  LoadingOutline,
  StopOutline,
  CloseCircleOutline,
  InboxOutline,
  RedoOutline,
  LockOutline,
  CodeOutline,
  TranslationOutline,
  CloseOutline,
  QuestionCircleOutline,
  CheckOutline,
  ArrowRightOutline,
} from '@ant-design/icons-angular/icons';
import { App } from './app';

bootstrapApplication(App, {
  providers: [
    provideAnimationsAsync(),
    provideNzI18n(en_US),
    provideNzIcons([
      AppstoreOutline,
      BranchesOutline,
      HistoryOutline,
      SearchOutline,
      PauseCircleOutline,
      PlayCircleOutline,
      PlusOutline,
      ClockCircleOutline,
      CheckCircleOutline,
      LoadingOutline,
      StopOutline,
      CloseCircleOutline,
      InboxOutline,
      RedoOutline,
      LockOutline,
      CodeOutline,
      TranslationOutline,
      CloseOutline,
      QuestionCircleOutline,
      CheckOutline,
      ArrowRightOutline,
    ]),
  ],
});
