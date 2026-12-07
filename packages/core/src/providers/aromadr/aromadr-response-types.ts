export interface AromaDrApiTestSmell {
  name?: string;
  startLine?: number;
  startColumn?: number;
  endLine?: number;
  endColumn?: number;
}

export interface AromaDrApiTest {
  name?: string;
  isExclusive?: boolean;
  isIgnored?: boolean;
  startLine?: number;
  startColumn?: number;
  endLine?: number;
  endColumn?: number;
  statements?: unknown[];
  events?: unknown[];
  asserts?: unknown[];
}

export interface AromaDrApiTestWithSmells {
  test?: AromaDrApiTest;
  testSmells?: AromaDrApiTestSmell[];
}

export interface AromaDrApiTestSuite {
  testSuite?: {
    name?: string;
    isExclusive?: boolean;
    isIgnored?: boolean;
    tests?: AromaDrApiTest[];
  };
  tests?: AromaDrApiTestWithSmells[];
}

export interface AromaDrFileResponse {
  testFileAST?: unknown;
  testSuites?: AromaDrApiTestSuite[];
}
