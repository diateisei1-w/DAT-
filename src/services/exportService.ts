import type { Chapter, Story } from '../types/domain';

export function buildStoryMarkdownExport(story: Story, chapters: Chapter[]): string {
  const header = [
    `# ${story.title}`,
    ``,
    `- Author: ${story.authorName}${story.coAuthors?.length ? ` (with ${story.coAuthors.join(', ')})` : ''}`,
    `- Format: ${story.format}`,
    `- Genre: ${story.primaryGenre}${story.subgenre ? ` / ${story.subgenre}` : ''}`,
    `- Original Language: ${story.language}`,
    `- Rating: ${story.rating}`,
    `- License: ${story.license ?? 'all_rights_reserved'}`,
    ``,
    story.synopsis ? `> ${story.synopsis.replace(/\n/g, '\n> ')}` : '',
    story.dedication ? `\n*Dedication: ${story.dedication}*` : '',
    ``,
    `---`,
    ``,
  ]
    .filter((line) => line !== '')
    .join('\n');

  const body = [...chapters]
    .sort((a, b) => a.order - b.order)
    .map((ch) => {
      const parts = [
        `## Chapter ${ch.order}: ${ch.title}`,
        ``,
        ch.contentMarkdown,
      ];
      if (ch.authorNote) {
        parts.push(``, `> **Author Note:** ${ch.authorNote}`);
      }
      return parts.join('\n');
    })
    .join('\n\n---\n\n');

  return `${header}\n\n${body}\n`;
}

export function triggerTextDownload(filename: string, content: string, mime = 'text/markdown;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
