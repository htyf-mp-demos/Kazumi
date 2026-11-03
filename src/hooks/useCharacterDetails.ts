import { useCallback, useEffect, useRef, useState } from 'react';
import {
  contentRequest,
  listData,
  type JsonObject,
} from '@/services/content-api';
import {
  parseCharacterDetails,
  type CharacterDetails,
} from '@/services/character-details';
import { log } from '@/services/logger';

/** CharacterPage starts both resources independently and never writes a retired route. */
export function useCharacterDetails(id: number) {
  const [character, setCharacter] = useState<CharacterDetails | null>(null),
    [comments, setComments] = useState<JsonObject[]>([]),
    [commentsPhase, setCommentsPhase] = useState<
      'loading' | 'loaded' | 'error'
    >('loading');
  const revisions = useRef({ info: 0, comments: 0 });
  const loadCharacter = useCallback(async () => {
    const request = ++revisions.current.info;
    setCharacter(null);
    try {
      const result = parseCharacterDetails(
        await contentRequest(`/p1/characters/${id}`, true),
      );
      if (revisions.current.info === request) setCharacter(result);
    } catch (error) {
      if (revisions.current.info === request) {
        log(
          `CharacterPage: failed to load character ${String(error)}`,
          'error',
        );
        setCharacter(parseCharacterDetails(null));
      }
    }
  }, [id]);
  const loadComments = useCallback(async () => {
    const request = ++revisions.current.comments;
    setCommentsPhase('loading');
    try {
      const result = listData(
        await contentRequest(`/p1/characters/${id}/comments`, true),
      );
      if (
        result.some(
          row => !row || typeof row !== 'object' || !Array.isArray(row.replies),
        )
      )
        throw Error('人物吐槽数据格式不正确');
      if (revisions.current.comments === request) {
        setComments(result);
        setCommentsPhase('loaded');
      }
    } catch (error) {
      if (revisions.current.comments === request) {
        log(`CharacterPage: failed to load comments ${String(error)}`, 'error');
        setCommentsPhase('error');
      }
    }
  }, [id]);
  useEffect(() => {
    const generation = revisions.current;
    void loadCharacter();
    void loadComments();
    return () => {
      generation.info++;
      generation.comments++;
    };
  }, [loadCharacter, loadComments]);
  return { character, comments, commentsPhase, loadCharacter, loadComments };
}
