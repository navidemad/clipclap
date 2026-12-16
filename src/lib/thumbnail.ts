export type Thumbnail = { title: string; part: string; moment: string; refs: string[] };

export function validThumbnail(value: Thumbnail) {
  return (
    !!value &&
    typeof value.title === 'string' &&
    !!value.title.trim() &&
    typeof value.part === 'string' &&
    (!value.part || /^[1-9]\d*$/.test(value.part)) &&
    typeof value.moment === 'string' &&
    Array.isArray(value.refs) &&
    value.refs.length <= 2 &&
    new Set(value.refs).size === value.refs.length &&
    value.refs.every((ref) => typeof ref === 'string' && ref.startsWith('char:'))
  );
}

export function thumbnailPrompt(template: string, { moment }: Thumbnail) {
  return moment.trim() ? `Moment à illustrer : ${moment.trim()}\n\n${template}` : template;
}
