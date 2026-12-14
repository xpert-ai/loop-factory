# 独立评审可行性与风险

由独立于设计者的评审助手委派单独的 Coding Invocation。读取 `requirement` 和 `previous` 中已接受的证据，沿 revision.json 的引用找到两份需求文件。核对 revisionId 以及包含清单在内的四份方案文件与已接受的 Artifact 版本。按原件重算 sha256 和字节数 size。禁止改写方案。

- `review.md` 逐项记录发现、证据、影响和处理建议。检查可行性、依赖、安全、兼容性、恢复方案及备选方案，核实每条需求对应的接口行为和验收检查。
- 仅在阻断项全部解决后生成 `approval-request.json`，写明 status=ready、scope=design_freeze、runId、roundId、generation、revisionId 和六份输入文件的精确引用。每份记录 fileName、artifactId、versionId、sha256 和 size。只请求项目所有者或管理员冻结此版本。

缺少证据、版本变化或仍有阻断项时保留诊断，不接受原 summary。修订后重新评审。通过后将两份文件分别写入指定的项目目标和本次 Invocation 交付目录。核对两处文件和导出的 Artifact 后才接受原 summary。冻结须经平台人工关口批准。禁止实施方案。
