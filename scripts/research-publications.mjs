// Only the five user-supplied publications already present in the approved trial.
import {createHash} from 'node:crypto';
const APPROVED = {
  "research-design-assets/paper-1.pdf": "091c8c8d6bb6f64c0623a66ea2a93db0b4e03925b228ef6bcb9d44fd66417e81",
  "research-design-assets/paper-2.pdf": "d3b372d18da95b5a031138c0b655e0a0c5f149ade64f942c2e36afce3d639f3d",
  "research-design-assets/paper-3.pdf": "620601e396ebee70088fe3a9be8bb3d49c5e5ed30765499aca9a0312188e29a1",
  "research-design-assets/paper-4.pdf": "894e2972ba27639d4180c32434f499aa1606117fa84da1e1b110511bc0f8f5dc",
  "research-design-assets/paper-5.pdf": "d1e9e359579aa2238a7f52bf3b295020799446972a9a6b4914a449df5df2c564"
};
export function isApprovedResearchPdf(relative, bytes) {
  const expected = APPROVED[relative.replaceAll('\\', '/')];
  return Boolean(expected && bytes.subarray(0, 5).toString() === '%PDF-' && createHash('sha256').update(bytes).digest('hex') === expected);
}
