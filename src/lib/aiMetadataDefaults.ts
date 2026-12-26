export type AiMetadataAnalysisField = "filename" | "tags" | "description" | "rating";

export interface AiMetadataAnalysisFieldConfig {
  enabled: boolean;
  prompt: string;
}

export type AiMetadataAnalysisConfig = Record<
  AiMetadataAnalysisField,
  AiMetadataAnalysisFieldConfig
>;

export const AI_METADATA_FIELDS: AiMetadataAnalysisField[] = [
  "filename",
  "tags",
  "description",
  "rating",
];

export const DEFAULT_AI_METADATA_ANALYSIS: AiMetadataAnalysisConfig = {
  filename: {
    enabled: true,
    prompt:
      '原文件名有意义时保持不变；仅当为乱码、时间戳或默认编号时重命名（不含扩展名）。\n格式：主题-类型（2~6 字概括类型，如海报、截图、界面、插画、参考图），禁止 / \\ : * ? " < > |，≤ 40 字。',
  },
  tags: {
    enabled: true,
    prompt:
      "输出 1~5 个简短标签，聚焦风格、题材与用途（如极简、复古、UI、海报、参考），避免“图片、素材、好看、高清”等空泛词。\n优先复用已有标签，不造同义重复词。",
  },
  description: {
    enabled: true,
    prompt:
      "原备注准确时保持不变；为空或无意义时，用 1~2 句客观描述内容、视觉特点与适用场景，不编造不可见信息。",
  },
  rating: {
    enabled: false,
    prompt:
      "给出 1~5 的整数评分：1=模糊/无用，2=一般，3=清晰可用，4=风格或用途明确，5=构图与复用价值俱佳。",
  },
};
