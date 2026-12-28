import type { StyleId } from '@shared/types'
import { createCinematic } from './cinematic'
import { createCode } from './code'
import { createConstellation } from './constellation'
import type { StageStyle } from './types'

export function createStyle(id: StyleId): StageStyle {
  switch (id) {
    case 'cinematic':
      return createCinematic()
    case 'constellation':
      return createConstellation()
    case 'code':
      return createCode(false)
    case 'code-visual':
      return createCode(true)
  }
}
