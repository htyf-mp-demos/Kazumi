import type { NavigatorScreenParams } from '@react-navigation/native';

import type { PluginRule, Road } from '@/collector';
import type { BangumiItem } from '@/types/bangumi';

export type TabParamList = {
  Popular: undefined;
  Timeline: undefined;
  Collect: undefined;
  My: undefined;
};

export type RootStackParamList = {
  KazumiDialog: { dialogId: number };
  MainTabs: NavigatorScreenParams<TabParamList>;
  Search:
    | {
        tag?: string;
        keyword?: string;
        query?: string;
        imageSearchResultId?: number;
      }
    | undefined;
  Character: {
    id: number;
    name: string;
    relation?: string;
    actorNames?: string[];
  };
  ImageSearch: { returnToSearch?: boolean } | undefined;
  ImagePreview: { imageUrls: string[]; initialIndex?: number };
  SubjectLink: { id: string };
  Downloads: undefined;
  Settings: undefined;
  SettingsDetail: { category: string };
  Sync: undefined;
  BangumiSync: undefined;
  WebdavSync: undefined;
  WebdavServer: undefined;
  Logs: undefined;
  About: undefined;
  Onboarding: undefined;
  History: undefined;
  Info: { bangumi: BangumiItem; loadAccountInterest?: boolean };
  SourcePicker: { bangumi: BangumiItem };
  PluginManage: undefined;
  PluginShop: undefined;
  BangumiProxy: undefined;
  PluginEditor: { rule: PluginRule; previousName?: string };
  PluginTest: { rule: PluginRule };
  Player: {
    bangumi: BangumiItem;
    rule: PluginRule;
    roads: Road[];
    roadIndex: number;
    episodeIndex: number;
    episodeHref: string;
    pluginName: string;
    sourceTitle?: string;
    sourceUrl?: string;
    openedFromSourcePicker?: true;
    offlineEpisodeIndices?: number[];
    offlineEpisodePageUrls?: string[];
    offlineEpisodeRoads?: number[];
    videoUrl?: string;
    offlineEpisodeIndex?: number;
    historyEpisodeIndex?: number;
  };
};

declare global {
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
  }
}
