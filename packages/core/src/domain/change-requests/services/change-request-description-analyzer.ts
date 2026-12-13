import type { ChangeRequestDetails } from '../change-request-types';
import type {
  ChangeRequestDescriptionAssessment,
  DescriptionQualityGrade,
  DescriptionSignal,
  DescriptionSignalId,
} from '../change-request-description-types';
import { DESCRIPTION_SIGNAL_DEFINITIONS } from '../change-request-description-types';

const SIGNAL_DEFINITIONS_BY_ID = new Map(
  DESCRIPTION_SIGNAL_DEFINITIONS.map((definition) => [definition.id, definition])
);

const PLACEHOLDER_DESCRIPTIONS = new Set([
  'na',
  'none',
  'todo',
  'tbd',
  'fixme',
  'wip',
  'description',
]);

const MINIMUM_MEANINGFUL_WORDS = 20;
const FULL_LENGTH_WORDS = 40;
const CODE_BLOCK_SCORE = 8;
const SCREENSHOT_SCORE = 7;

const SECTION_PATTERN = /(^|\n)\s{0,3}#{1,6}\s+\S/;
const LABELLED_SECTION_PATTERN =
  /(^|\n)\s*(summary|overview|context|description|what changed|why|how to test|testing|changes)\s*[:\-]?\s*(\n|$)/i;
const LIST_PATTERN = /(^|\n)\s*([-*+]|\d+\.)\s+\S/;
const TESTING_PATTERN =
  /\b(test|tests|tested|testing|how to test|verification|verified|qa|manual test|steps to reproduce)\b/i;
const ISSUE_REFERENCE_PATTERN =
  /\b(?:fixes|closes|resolves|refs?|references?)\s+#?\d+|#\d+|\b[A-Z][A-Z0-9]{1,9}-\d+\b/i;
const LINK_PATTERN = /https?:\/\/\S+|www\.\S+/i;
const CODE_BLOCK_PATTERN = /```[\s\S]*?```/;
const IMAGE_PATTERN = /!\[[^\]]*\]\([^)]*\)|<img\b/i;

export class ChangeRequestDescriptionAnalyzer {
  analyze(changeRequest: ChangeRequestDetails): ChangeRequestDescriptionAssessment {
    const description =
      typeof changeRequest.description === 'string' ? changeRequest.description : '';
    const normalized = this.normalize(description);
    const wordCount = this.countWords(normalized);
    const missing = this.isMissingDescription(description);
    const signals = missing
      ? this.buildMissingSignals()
      : this.detectSignals(description, wordCount);
    const score = this.round(signals.reduce((total, signal) => total + signal.score, 0));

    return {
      id: changeRequest.id,
      number: changeRequest.number,
      title: changeRequest.title,
      author: changeRequest.author?.login || 'unknown',
      url: changeRequest.url,
      score,
      grade: this.resolveGrade(score, missing),
      wordCount,
      characterCount: description.trim().length,
      signals,
      missingSignals: signals.filter((signal) => !signal.present).map((signal) => signal.id),
    };
  }

  private detectSignals(description: string, wordCount: number): DescriptionSignal[] {
    const hasCodeBlock = CODE_BLOCK_PATTERN.test(description);
    const hasImage = IMAGE_PATTERN.test(description);
    const hasSections =
      SECTION_PATTERN.test(description) || LABELLED_SECTION_PATTERN.test(description);
    const hasLists = LIST_PATTERN.test(description);
    const hasTesting = TESTING_PATTERN.test(description);
    const hasIssueReference = ISSUE_REFERENCE_PATTERN.test(description);
    const hasLinks = LINK_PATTERN.test(
      description.replace(CODE_BLOCK_PATTERN, ' ').replace(IMAGE_PATTERN, ' ')
    );
    const lengthScore =
      (Math.min(wordCount, FULL_LENGTH_WORDS) / FULL_LENGTH_WORDS) * this.weightOf('length');

    return [
      this.buildSignal('description', true, this.weightOf('description')),
      this.buildSignal('length', wordCount >= MINIMUM_MEANINGFUL_WORDS, lengthScore),
      this.buildSignal('sections', hasSections, hasSections ? this.weightOf('sections') : 0),
      this.buildSignal('lists', hasLists, hasLists ? this.weightOf('lists') : 0),
      this.buildSignal('testing', hasTesting, hasTesting ? this.weightOf('testing') : 0),
      this.buildSignal(
        'issue_reference',
        hasIssueReference,
        hasIssueReference ? this.weightOf('issue_reference') : 0
      ),
      this.buildSignal('links', hasLinks, hasLinks ? this.weightOf('links') : 0),
      this.buildSignal(
        'code_or_screenshots',
        hasCodeBlock || hasImage,
        (hasCodeBlock ? CODE_BLOCK_SCORE : 0) + (hasImage ? SCREENSHOT_SCORE : 0)
      ),
    ];
  }

  private buildSignal(id: DescriptionSignalId, present: boolean, score: number): DescriptionSignal {
    const definition = SIGNAL_DEFINITIONS_BY_ID.get(id)!;
    return {
      ...definition,
      present,
      score: this.round(score),
    };
  }

  private buildMissingSignals(): DescriptionSignal[] {
    return DESCRIPTION_SIGNAL_DEFINITIONS.map((definition) => ({
      ...definition,
      present: false,
      score: 0,
    }));
  }

  private weightOf(id: DescriptionSignalId): number {
    return SIGNAL_DEFINITIONS_BY_ID.get(id)!.weight;
  }

  private normalize(description: string): string {
    return description
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/`[^`]*`/g, ' ')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/<[^>]+>/g, ' ')
      .replace(/https?:\/\/\S+/g, ' ')
      .replace(/[^A-Za-z0-9\s]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private countWords(normalized: string): number {
    return normalized.length === 0 ? 0 : normalized.split(' ').length;
  }

  private isMissingDescription(description: string): boolean {
    const normalized = description
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '');
    return normalized.length === 0 || PLACEHOLDER_DESCRIPTIONS.has(normalized);
  }

  private resolveGrade(score: number, missing: boolean): DescriptionQualityGrade {
    if (missing) return 'missing';
    if (score >= 80) return 'excellent';
    if (score >= 60) return 'good';
    if (score >= 40) return 'fair';
    return 'poor';
  }

  private round(value: number): number {
    return Math.round(value * 100) / 100;
  }
}
