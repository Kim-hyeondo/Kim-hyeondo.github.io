import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// src/content/notes/ 안의 모든 .md 파일이 하나의 "낱장"이 됩니다.
// 파일 이름이 주소가 됩니다: notes/my-first-note.md → /notes/my-first-note/
// 사진이 여러 장인 글은 폴더로 만들어도 됩니다: notes/gwangju/index.md + 사진들
const notes = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/notes' }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      // 부제 줄들 (Word 원고에서 제목 아래 가운데 정렬 문단)
      subtitle: z.array(z.string()).default([]),
      // 웹에서 표시(형광펜, 수정테이프 등)를 한 제목·부제. 올리기가 만들어 넣습니다.
      titleHtml: z.string().optional(),
      subtitleHtml: z.array(z.string()).optional(),
      date: z.coerce.date(),
      type: z.enum(['essay', 'paper', 'reading', 'photo', 'project']).default('essay'),
      // 책상 위 낱장에 보일 짧은 소개. 비우면 본문 앞부분을 씁니다.
      description: z.string().optional(),
      // 논문/책 정보. 예: "존 버거, 『모든 것을 소중히 하라』, 열화당, 2008"
      source: z.string().optional(),
      // 원문 링크(논문 arXiv, 번역 원문 등)
      link: z.string().url().optional(),
      // 대표 사진. 사진 글이라면 꼭 넣어주세요.
      cover: image().optional(),
      // 독서 기록(type: reading)의 책. 있으면 첫 화면에 A4 보고서 대신 책이 놓이고, 글 안쪽도 책 판형의 낱장이 됨.
      // 표지는 미리 만든 그림 public/books/<글 주소>.webp (없으면 임시로 흰 표지에 제목만)
      // pages: 전체 쪽수 (글 페이지 위쪽 옆면 띠에서 인덱스 위치)
      // size: 책 크기 mm [가로, 세로]. 안 쓰면 135×215
      // chapters: [{ title, page }] 목차 (안 써도 됨)
      book: z
        .object({
          title: z.string(),
          subtitle: z.string().optional(),
          author: z.string().optional(),
          pages: z.number().int().positive(),
          size: z.tuple([z.number(), z.number()]).optional(),
          // 목차: 장 제목과 시작 쪽. 왼쪽 옆면 막대에 장 자리와 그 장의 인덱스 수가 나옴
          chapters: z.array(z.object({ title: z.string(), page: z.number().int().positive() })).default([]),
        })
        .optional(),
      // 글에 붙일 인덱스(분류). 여러 개 붙일 수 있어요. 예: [과학철학, 광학]
      tags: z.array(z.string()).default([]),
      lang: z.enum(['ko', 'en']).default('ko'),
      // true면 사이트에 나타나지 않습니다(쓰는 중인 글).
      draft: z.boolean().default(false),
      // true면 첫 화면과 글 목록에서 빠지고 주소(링크)로만 열립니다. 비밀은 아닙니다.
      unlisted: z.boolean().default(false),
      // Word 원고에서 만들어진 글이면 원고 파일 이름
      docx: z.string().optional(),
    }),
});

export const collections = { notes };
