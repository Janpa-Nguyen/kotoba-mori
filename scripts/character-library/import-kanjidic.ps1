param([Parameter(Mandatory)][string]$SourceDirectory,[Parameter(Mandatory)][string]$OutputDirectory,[switch]$Verify)
$ErrorActionPreference='Stop'
$source=[IO.Path]::GetFullPath($SourceDirectory)
$out=[IO.Path]::GetFullPath($OutputDirectory)
$utf=[Text.UTF8Encoding]::new($false,$true)
$nl=[string][char]10
function Sha([byte[]]$b){$h=[Security.Cryptography.SHA256]::Create();try{return [Convert]::ToHexString($h.ComputeHash($b)).ToLowerInvariant()}finally{$h.Dispose()}}
function FileSha([string]$p){return (Get-FileHash -LiteralPath $p -Algorithm SHA256).Hash.ToLowerInvariant()}
function CompactJson($v){return ConvertTo-Json -InputObject $v -Depth 20 -Compress}
function DoWrite([string]$name,[byte[]]$data){
 $p=Join-Path $out $name
 if($Verify){if(-not [IO.File]::Exists($p) -or (FileSha $p) -ne (Sha $data)){throw "Reproducibility mismatch: $name"}}
 else{if([IO.File]::Exists($p)){throw "Refuse overwrite: $name"};[IO.File]::WriteAllBytes($p,$data)}
}
function Check([bool]$b,[string]$msg){if(-not $b){throw $msg}}
function IntNode($node,[int]$lo,[int]$hi){if($null -eq $node){return $null};$v=0;Check ([int]::TryParse($node.InnerText,[ref]$v) -and $v -ge $lo -and $v -le $hi) 'Invalid integer field';return $v}
function TextUnique($nodes){
 $items=[Collections.Generic.List[string]]::new();$seen=[Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
 foreach($n in $nodes){$s=$n.InnerText;if(-not [string]::IsNullOrWhiteSpace($s) -and $seen.Add($s)){$items.Add($s)}}
 return ,$items.ToArray()
}
$files=[ordered]@{
 'kanjidic2.xml.gz'='https://www.edrdg.org/kanjidic/kanjidic2.xml.gz'
 'Unihan.zip'='https://www.unicode.org/Public/18.0.0/ucd/Unihan.zip'
 'UnicodeData.txt'='https://www.unicode.org/Public/18.0.0/ucd/UnicodeData.txt'
 'Scripts.txt'='https://www.unicode.org/Public/18.0.0/ucd/Scripts.txt'
 'ScriptExtensions.txt'='https://www.unicode.org/Public/18.0.0/ucd/ScriptExtensions.txt'
 'unicode-license.txt'='https://www.unicode.org/license.txt'
 'edrdg-license.html'='https://www.edrdg.org/edrdg/licence.html'
 'kanjidic-documentation.html'='https://www.edrdg.org/wiki/KANJIDIC_Project.html'
 'kanjidic-dtd.html'='https://www.edrdg.org/kanjidic/kanjidic2_dtdh.html'
}
$sources=@(foreach($key in $files.Keys){$p=Join-Path $source $key; Check ([IO.File]::Exists($p)) "Missing source $key";[ordered]@{file=$key;url=$files[$key];bytes=(Get-Item -LiteralPath $p).Length;sha256=(FileSha $p)}})
Check ([IO.File]::ReadAllText((Join-Path $source 'Scripts.txt'),$utf).StartsWith('# Scripts-18.0.0.txt')) 'Scripts version mismatch'
Check ([IO.File]::ReadAllText((Join-Path $source 'ScriptExtensions.txt'),$utf).StartsWith('# ScriptExtensions-18.0.0.txt')) 'ScriptExtensions version mismatch'
Check ([IO.File]::ReadAllText((Join-Path $source 'unicode-license.txt'),$utf).Contains('UNICODE LICENSE V3')) 'Unicode license mismatch'
# XML parser resolves no network or external entities.
$zipPath=Join-Path $source 'kanjidic2.xml.gz'
$raw=[IO.File]::ReadAllBytes($zipPath);Check ($raw.Length -gt 10 -and $raw[0] -eq 31 -and $raw[1] -eq 139 -and $raw[2] -eq 8) 'Not gzip'
$gzipDate=[DateTimeOffset]::FromUnixTimeSeconds([BitConverter]::ToUInt32($raw,4)).ToString("yyyy-MM-ddTHH:mm:ss'Z'")
$gflags=$raw[3];$gzname=$null
$i=10;if($gflags-band 4){$i+=2+[BitConverter]::ToUInt16($raw,$i)}
if($gflags-band 8){$j=$i;while($j -lt $raw.Length -and $raw[$j] -ne 0){$j++};Check ($j -lt $raw.Length) 'Invalid gzip name';$gzname=[Text.Encoding]::Latin1.GetString($raw,$i,$j-$i)}
$fd=[IO.File]::OpenRead($zipPath)
$gz=[IO.Compression.GZipStream]::new($fd,[IO.Compression.CompressionMode]::Decompress)
$settings=[Xml.XmlReaderSettings]::new();$settings.DtdProcessing=[Xml.DtdProcessing]::Parse;$settings.XmlResolver=$null;$settings.MaxCharactersInDocument=50000000;$settings.MaxCharactersFromEntities=100000
$xml=[Xml.XmlDocument]::new();$xml.XmlResolver=$null
try{$reader=[Xml.XmlReader]::Create($gz,$settings);try{$xml.Load($reader)}finally{$reader.Dispose()}}finally{$gz.Dispose();$fd.Dispose()}
Check ($xml.DocumentElement.LocalName -eq 'kanjidic2') 'Unexpected XML root'
$header=$xml.DocumentElement.SelectSingleNode('header')
$creation=$header.SelectSingleNode('date_of_creation').InnerText;$database=$header.SelectSingleNode('database_version').InnerText;$fileVersion=$header.SelectSingleNode('file_version').InnerText
Check ($creation -match '^\d{4}-\d{2}-\d{2}$') 'Invalid XML version date'
$characters=$xml.SelectNodes('/kanjidic2/character'); Check ($characters.Count -ge 13000 -and $characters.Count -lt 15000) 'Unexpected character count, review source'
# Search only kVietnamese across Unihan data members without extracting archive.
Add-Type -AssemblyName System.IO.Compression.FileSystem
$vi=[Collections.Generic.Dictionary[int,string]]::new()
$uz=[IO.Compression.ZipFile]::OpenRead((Join-Path $source 'Unihan.zip'));$uMatches=[Collections.Generic.List[string]]::new();$tab=[string][char]9;$needle=$tab+'kVietnamese'+$tab
try{
 Check ($uz.Entries.Count -gt 0 -and $uz.Entries.Count -lt 30) 'Unexpected Unihan member count'
 foreach($entry in $uz.Entries){
  if($entry.FullName -notmatch '^Unihan_[A-Za-z]+\.txt$'){continue}
  Check ($entry.Length -le 100000000) 'Unexpected Unihan member size';$sr=[IO.StreamReader]::new($entry.Open(),$utf,$false)
  try{$hit=0;while($null -ne ($line=$sr.ReadLine())){
    if($line.Contains($needle)){
     $parts=$line.Split([char]9);Check ($parts.Count -eq 3 -and $parts[0] -match '^U\+[0-9A-F]{4,6}$' -and $parts[1] -eq 'kVietnamese' -and $parts[2].Length -gt 0) 'Invalid kVietnamese record'
     $cp=[Convert]::ToInt32($parts[0].Substring(2),16);Check (-not $vi.ContainsKey($cp)) 'Duplicate kVietnamese'
     $vi.Add($cp,$parts[2].Normalize([Text.NormalizationForm]::FormC));$hit++
    }
   };if($hit){$uMatches.Add($entry.FullName)}
  }finally{$sr.Dispose()}
 }
}finally{$uz.Dispose()}
Check ($vi.Count -ge 7000) 'Missing Unihan readings'
$map=[Collections.Generic.SortedDictionary[int,object]]::new()
$gradeCounts=[ordered]@{'1'=0;'2'=0;'3'=0;'4'=0;'5'=0;'6'=0;'8'=0;'9'=0;'10'=0;'null'=0}
$present=[ordered]@{strokeCount=0;classicalRadical=0;frequency=0;on=0;kun=0;nanori=0;meaningsEn=0;vietnameseReading=0;supplementaryPlanes=0}
$sourceGrouped=0
foreach($c in $characters){
 $literal=$c.SelectSingleNode('literal').InnerText
 Check ($literal.Length -eq 1 -or ($literal.Length -eq 2 -and [char]::IsSurrogatePair($literal,0))) 'Non-single-scalar literal'
 $cp=[char]::ConvertToUtf32($literal,0); Check ($cp -ge 0x3400 -and $cp -le 0x10ffff -and -not ($cp -ge 0xd800 -and $cp -le 0xdfff)) 'Invalid literal scalar'
 $uc=$c.SelectNodes('codepoint/cp_value[@cp_type="ucs"]');Check ($uc.Count -eq 1 -and $uc[0].InnerText -match '^[0-9A-Fa-f]{4,6}$' -and [Convert]::ToInt32($uc[0].InnerText,16) -eq $cp) 'Literal/UCS mismatch'
 Check (-not $map.ContainsKey($cp)) 'Duplicate scalar (do not NFC-collapse)'
 $grade=IntNode ($c.SelectSingleNode('misc/grade')) 1 10; $gs=if($null -eq $grade){'null'}else{[string]$grade};Check ($gradeCounts.Contains($gs)) 'Unknown grade';$gradeCounts[$gs]++
 $strokes=IntNode ($c.SelectSingleNode('misc/stroke_count')) 1 100
 $radical=IntNode ($c.SelectSingleNode('radical/rad_value[@rad_type="classical"]')) 1 214
 $freq=IntNode ($c.SelectSingleNode('misc/freq')) 1 9999
 $on=TextUnique ($c.SelectNodes('reading_meaning/rmgroup/reading[@r_type="ja_on"]'))
 $kun=TextUnique ($c.SelectNodes('reading_meaning/rmgroup/reading[@r_type="ja_kun"]'))
 $nanori=TextUnique ($c.SelectNodes('reading_meaning/nanori'))
 $meaning=TextUnique ($c.SelectNodes('reading_meaning/rmgroup/meaning[not(@m_lang) or @m_lang="en"]'))
 $v=$null;if($vi.ContainsKey($cp)){$v=$vi[$cp]}
 if($null -ne $strokes){$present.strokeCount++};if($null -ne $radical){$present.classicalRadical++};if($null -ne $freq){$present.frequency++};if($on.Count){$present.on++};if($kun.Count){$present.kun++};if($nanori.Count){$present.nanori++};if($meaning.Count){$present.meaningsEn++};if($null -ne $v){$present.vietnameseReading++};if($cp -gt 0xffff){$present.supplementaryPlanes++}
 if($c.SelectNodes('reading_meaning/rmgroup').Count -gt 1){$sourceGrouped++}
 $row=[object[]]@($literal,$grade,$strokes,$radical,$freq,$on,$kun,$nanori,$meaning,$v);Check ($row.Length -eq 10) 'Bad row width'
 $map.Add($cp,$row)
}
$rows=[object[]]$map.Values; Check ($rows.Count -eq $characters.Count) 'Missing rows'
$kanjiBytes=$utf.GetBytes((CompactJson $rows)+$nl)
$indexBytes=$utf.GetBytes((($map.Keys|ForEach-Object {$_.ToString('X')})-join $nl)+$nl)
# Unicode assigned scalar inventory: exact Script Hira/Kana plus ScriptExtensions.
$scriptRanges=[Collections.Generic.List[object]]::new();$extRanges=[Collections.Generic.List[object]]::new()
function ReadRanges([string]$path,[string]$target){
 foreach($line in [IO.File]::ReadLines($path,$utf)){
  if($line -notmatch '^\s*([0-9A-F]{4,6})(?:\.\.([0-9A-F]{4,6}))?\s*;\s*([A-Za-z_ ]+)\s*(?:#.*)?$'){continue}
  $a=[Convert]::ToInt32($Matches[1],16);$b=$a;if($Matches[2]){$b=[Convert]::ToInt32($Matches[2],16)};$value=$Matches[3].Trim()
  if($target -eq 'script'){$scriptRanges.Add(@($a,$b,$value))}else{if(($value -split '\s+') -contains 'Hira' -or ($value -split '\s+') -contains 'Kana'){$extRanges.Add(@($a,$b,$value))}}
 }
}
ReadRanges (Join-Path $source 'Scripts.txt') 'script';ReadRanges (Join-Path $source 'ScriptExtensions.txt') 'ext'
$kc=[Collections.Generic.SortedDictionary[int,object]]::new()
foreach($range in $scriptRanges){if($range[2] -in @('Hiragana','Katakana')){for($cp=$range[0];$cp -le $range[1];$cp++){$kc[$cp]=[ordered]@{script=$range[2];extensions=@()}}}}
foreach($range in $extRanges){for($cp=$range[0];$cp -le $range[1];$cp++){
 if(-not $kc.ContainsKey($cp)){foreach($s in $scriptRanges){if($cp -ge $s[0] -and $cp -le $s[1]){$kc[$cp]=[ordered]@{script=$s[2];extensions=@()};break}}}
 Check ($kc.ContainsKey($cp)) 'ScriptExtensions scalar no Scripts row';$kc[$cp].extensions=[string[]]($range[2] -split '\s+')
}}
$kana=[Collections.Generic.List[object]]::new();$seenKana=[Collections.Generic.HashSet[int]]::new()
foreach($line in [IO.File]::ReadLines((Join-Path $source 'UnicodeData.txt'),$utf)){$a=$line.Split(';');if($a.Length -ne 15){throw 'Invalid UnicodeData fields'};$cp=[Convert]::ToInt32($a[0],16);if(-not $kc.ContainsKey($cp)){continue};Check ($seenKana.Add($cp)) 'Duplicate UCD scalar';$p=$kc[$cp];$kana.Add([object[]]@([char]::ConvertFromUtf32($cp),$cp.ToString('X'),$p.script,$a[1],$a[2],$p.extensions))}
Check ($kana.Count -eq $kc.Count) 'Missing assigned UCD kana scalar'
$kanaList=[object[]]$kana.ToArray();$kanaCounts=[ordered]@{Hiragana=0;Katakana=0;Common=0;Inherited=0;Other=0}
foreach($k in $kanaList){if($kanaCounts.Contains($k[2])){$kanaCounts[$k[2]]++}else{$kanaCounts.Other++}}
$kanaBytes=$utf.GetBytes((CompactJson $kanaList)+$nl)
$manifest=[ordered]@{
 schema='km-kanjidic-v1';version=$creation;databaseVersion=$database;fileVersion=$fileVersion;count=$rows.Count;sha256=(Sha $kanjiBytes);bytes=$kanjiBytes.Length
 fields=@('literal','grade','strokes','radical','freq','on','kun','nanori','meaningsEn','hanViet')
 codepoint='Exact uppercase hex from Unicode scalar of literal, verified against source ucs; never NFC/NFKC literal.'
 license='CC-BY-SA-4.0';licenseUrl='https://creativecommons.org/licenses/by-sa/4.0/';copyright='James William Breen and Electronic Dictionary Research and Development Group'
 unicodeLicense='Unicode-License-V3';unicodeVersion='18.0.0';unicodeLicenseUrl='https://www.unicode.org/license.txt';unicodeCopyright='Unicode, Inc.'
 counts=[ordered]@{grades=$gradeCounts;present=$present;multiMeaningGroups=$sourceGrouped;unihanVietnameseReadings=$vi.Count;unihanVietnameseMembers=$uMatches.ToArray();kanaAssigned=$kana.Count;kanaScripts=$kanaCounts}
 kana=[ordered]@{schema='km-kana-ucd-v1';file='kana-script.json';count=$kana.Count;sha256=(Sha $kanaBytes);bytes=$kanaBytes.Length;fields=@('literal','hex','script','unicodeName','category','scriptExtensions');coverage='Assigned UCD scalars with Script Hiragana/Katakana or Script_Extensions includes Hira/Kana; not a list of basic teaching syllables/phonetic combinations.'}
 sourceGzip=[ordered]@{mtimeUtc=$gzipDate;flags=$gflags;os=$raw[9];originalFilename=$gzname};sources=$sources
 notes=@('Raw scalar sort; no normalization of Kanji literal, no collapsed compatibility glyphs.','First source stroke_count is accepted count; classical radical only, source frequency ranking (this snapshot 1–2501, beyond older DTD description).','Japanese on/kun/name readings and English meanings only, exact strings in source order with stable exact deduplication; reading/meaning group associations flattened. No SKIP, other query/dictionary codes, legacy JLPT, or other language meanings.','hanViet is Unihan kVietnamese only (pronunciation in Quoc ngu, not a translation or necessarily strictly Sino-Vietnamese); NFC display normalization; null means unavailable.','Grade 1–6 school grades, 8 other Joyo, 9/10 Jinmeiyo; no official modern JLPT labels.','Monthly source refresh required per EDRDG license; run importer on verified official snapshots, compare counts/pins, update manifest and release caches.')
}
if(-not $Verify){Check (-not (Test-Path -LiteralPath $out)) 'Output dir exists; use a new review folder or -Verify';[IO.Directory]::CreateDirectory($out)|Out-Null}
DoWrite 'kanjidic.json' $kanjiBytes
DoWrite 'kanjidic-codepoints.txt' $indexBytes
DoWrite 'kana-script.json' $kanaBytes
DoWrite 'manifest.json' ($utf.GetBytes((ConvertTo-Json -InputObject $manifest -Depth 20)+$nl))
DoWrite 'UNICODE-LICENSE.txt' ([IO.File]::ReadAllBytes((Join-Path $source 'unicode-license.txt')))
DoWrite 'EDRDG-LICENSE.html' ([IO.File]::ReadAllBytes((Join-Path $source 'edrdg-license.html')))
DoWrite 'EDRDG-DOCUMENTATION.html' ([IO.File]::ReadAllBytes((Join-Path $source 'kanjidic-documentation.html')))
DoWrite 'EDRDG-DTD.html' ([IO.File]::ReadAllBytes((Join-Path $source 'kanjidic-dtd.html')))
$notice=@(
'KANJIDIC2-derived character library (Japanese readings and English meanings)',
'Copyright James William Breen and Electronic Dictionary Research and Development Group.',
'Adapted data: CC BY-SA 4.0, https://creativecommons.org/licenses/by-sa/4.0/',
'EDRDG project: https://www.edrdg.org/wiki/KANJIDIC_Project.html',
'License conditions: https://www.edrdg.org/edrdg/licence.html',
'Official source: https://www.edrdg.org/kanjidic/kanjidic2.xml.gz',
'Source data selection, compact arrangement, field flattening and exact duplicate removal; no third-party query codes or non-English definitions.',
'Unicode 18.0.0 Unihan kVietnamese and UCD kana script data: Copyright Unicode, Inc.',
'Unicode License V3; full notice in UNICODE-LICENSE.txt, https://www.unicode.org/license.txt',
'kVietnamese is a reading in Quoc ngu, not a Vietnamese meaning.',
'The combined adapted kanjidic data is distributed under CC BY-SA 4.0 with Unicode notice retained.',
'The separate UCD kana-script data is under Unicode License V3.',
'Neither source endorses Kotoba Mori. Dates, source pins, schema and transformations are in manifest.json.',
'Regular refresh: at least monthly obtain official source snapshots at the URLs above/manifest, verify versions and licensing, generate with import-kanjidic.ps1 to a new review folder, check all assertions and -Verify; compare coverage and hashes, update version and cache pins before release. Do not publish stale/failed imports.'
)
DoWrite 'NOTICE.txt' ($utf.GetBytes(($notice -join $nl)+$nl))
[ordered]@{verify=[bool]$Verify;count=$rows.Count;version=$creation;database=$database;gzipDate=$gzipDate;kanjiBytes=$kanjiBytes.Length;kanjiSHA=(Sha $kanjiBytes);indexSHA=(Sha $indexBytes);manifestSHA=(FileSha (Join-Path $out 'manifest.json'));kanaSHA=(Sha $kanaBytes);kanaCount=$kana.Count;grades=$gradeCounts;present=$present;kanaScripts=$kanaCounts;unihanVietnameseReadings=$vi.Count;kVietnameseMembers=$uMatches.ToArray();rows=(Get-Item -LiteralPath (Join-Path $out 'kanjidic.json')).Length}|ConvertTo-Json -Depth 10
