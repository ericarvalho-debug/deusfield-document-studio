-- Tabela para armazenar análises de documentos (classificação/extração)
CREATE TABLE IF NOT EXISTS document_analysis (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID REFERENCES cases(id) ON DELETE SET NULL,
  document_type TEXT NOT NULL CHECK (document_type IN ('peticao', 'geral', 'contrato', 'custom')),
  extracted_data JSONB NOT NULL,
  raw_text TEXT,
  provider TEXT,
  model TEXT,
  tokens_used INT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Índices
CREATE INDEX IF NOT EXISTS idx_document_analysis_case_id ON document_analysis(case_id);
CREATE INDEX IF NOT EXISTS idx_document_analysis_type ON document_analysis(document_type);
CREATE INDEX IF NOT EXISTS idx_document_analysis_created ON document_analysis(created_at DESC);

-- RLS
ALTER TABLE document_analysis ENABLE ROW LEVEL SECURITY;

-- Políticas
CREATE POLICY "Users can view own document analyses" ON document_analysis
  FOR SELECT USING (
    case_id IN (SELECT id FROM cases WHERE user_id = auth.uid())
    OR auth.uid() IN (SELECT user_id FROM profiles WHERE role IN ('admin', 'lawyer'))
  );

CREATE POLICY "Users can insert document analyses" ON document_analysis
  FOR INSERT WITH CHECK (
    case_id IN (SELECT id FROM cases WHERE user_id = auth.uid())
    OR auth.uid() IN (SELECT user_id FROM profiles WHERE role IN ('admin', 'lawyer', 'secretary'))
  );

CREATE POLICY "Admins can manage all" ON document_analysis
  FOR ALL USING (auth.uid() IN (SELECT user_id FROM profiles WHERE role = 'admin'));

-- Trigger updated_at
CREATE TRIGGER update_document_analysis_updated_at
  BEFORE UPDATE ON document_analysis
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Comentário
COMMENT ON TABLE document_analysis IS 'Armazena resultados de classificação/extração de documentos jurídicos via IA (Meta AI)';
COMMENT ON COLUMN document_analysis.extracted_data IS 'Dados estruturados extraídos conforme schema da petição/documento';