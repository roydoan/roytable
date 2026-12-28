<template>
  <div class="h-full flex flex-col p-5 gap-4 overflow-y-auto">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex items-center gap-2">
        <a-select v-model:value="language" style="width: 170px">
          <a-select-option v-for="lang in languages" :key="lang" :value="lang">
            {{ lang }}
          </a-select-option>
        </a-select>
        <a-segmented v-model:value="operation" :options="operations" />
      </div>

      <div class="flex items-center gap-2">
        <a-button @click="copyCode">{{ $t('tools.copySnippet') }}</a-button>
        <a :href="`${apiBase}/swagger`" target="_blank" rel="noopener">
          <a-button type="primary">{{ $t('tools.openSwagger') }}</a-button>
        </a>
      </div>
    </div>

    <div class="text-xs font-mono opacity-75">
      {{ $t('cleanup.endpointLabel') }}: {{ methodForOp }} {{ endpointUrl }}
    </div>

    <pre
      class="flex-1 p-4 rounded-xl border text-xs font-mono overflow-auto m-0 leading-relaxed"
      :style="{
        backgroundColor: 'var(--color-gray-50)',
        borderColor: 'var(--nc-border-subtle)',
        color: 'var(--nc-text-primary)',
      }"
    ><code>{{ generatedSnippet }}</code></pre>
  </div>
</template>

<script setup lang="ts">
import { message } from 'ant-design-vue';

const route = useRoute();
const baseStore = useBaseStore();
const { apiBase } = useApi();

const languages = [
  'Shell',
  'Javascript',
  'Node',
  'RoyTable JS (Fetch)',
  'Php',
  'Python',
  'Ruby',
  'Java',
  'C',
] as const;

type Lang = (typeof languages)[number];
const language = ref<Lang>('Shell');
const operation = ref<'List' | 'Read' | 'Create' | 'Update' | 'Delete'>('List');
const operations = ['List', 'Read', 'Create', 'Update', 'Delete'];

const baseId = computed(() => (route.params.bid as string) || '<baseId>');
const tableId = computed(() => baseStore.activeTable?.id || '<tableId>');

const endpointUrl = computed(() => {
  const base = `${apiBase}/api/v3/data/${baseId.value}/${tableId.value}/records`;
  if (operation.value === 'List') return `${base}?page=1&pageSize=25`;
  if (operation.value === 'Create') return base;
  return `${base}/1`;
});

const methodForOp = computed(() => {
  if (operation.value === 'Create') return 'POST';
  if (operation.value === 'Update') return 'PATCH';
  if (operation.value === 'Delete') return 'DELETE';
  return 'GET';
});

const sampleBody = computed(() =>
  JSON.stringify({ Title: 'New ERP Item' }, null, 2),
);

const generatedSnippet = computed(() => {
  const url = endpointUrl.value;
  const method = methodForOp.value;
  const hasBody = method === 'POST' || method === 'PATCH';

  switch (language.value) {
    case 'Shell':
      return hasBody
        ? `curl -X ${method} '${url}' \\\n  -H 'xc-token: <YOUR_API_TOKEN>' \\\n  -H 'Content-Type: application/json' \\\n  -d '${JSON.stringify({ Title: 'New ERP Item' })}'`
        : `curl -X ${method} '${url}' \\\n  -H 'xc-token: <YOUR_API_TOKEN>'`;

    case 'Javascript':
      return `const res = await fetch('${url}', {\n  method: '${method}',\n  headers: {\n    'xc-token': '<YOUR_API_TOKEN>',\n    'Content-Type': 'application/json'\n  }${hasBody ? `,\n  body: JSON.stringify(${sampleBody})` : ''}\n});\nconst data = await res.json();\nconsole.log(data);`;

    case 'Node':
      return `import axios from 'axios';\n\nconst { data } = await axios({\n  method: '${method}',\n  url: '${url}',\n  headers: { 'xc-token': '<YOUR_API_TOKEN>' }${hasBody ? `,\n  data: ${sampleBody}` : ''}\n});\nconsole.log(data);`;

    case 'RoyTable JS (Fetch)':
      return `// RoyTable REST API Client (Base: ${baseId.value}, Table: ${tableId.value})\nconst res = await fetch('${url}', {\n  method: '${method}',\n  headers: {\n    'xc-token': '<YOUR_API_TOKEN>',\n    'Content-Type': 'application/json'\n  }${hasBody ? `,\n  body: JSON.stringify(${sampleBody})` : ''}\n});\nconst data = await res.json();\nconsole.log(data);`;

    case 'Php':
      return `<?php\n$ch = curl_init('${url}');\ncurl_setopt($ch, CURLOPT_CUSTOMREQUEST, '${method}');\ncurl_setopt($ch, CURLOPT_RETURNTRANSFER, true);\ncurl_setopt($ch, CURLOPT_HTTPHEADER, [\n  'xc-token: <YOUR_API_TOKEN>',\n  'Content-Type: application/json'\n]);${hasBody ? `\ncurl_setopt($ch, CURLOPT_POSTFIELDS, '${JSON.stringify({ Title: 'New ERP Item' })}');` : ''}\n$response = curl_exec($ch);\necho $response;\n`;

    case 'Python':
      return `import requests\n\nres = requests.request(\n    "${method}",\n    "${url}",\n    headers={"xc-token": "<YOUR_API_TOKEN>"}${hasBody ? `,\n    json={"Title": "New ERP Item"}` : ''}\n)\nprint(res.json())`;

    case 'Ruby':
      return `require 'net/http'\nrequire 'uri'\n\nuri = URI('${url}')\nreq = Net::HTTP::${method === 'GET' ? 'Get' : method === 'POST' ? 'Post' : method === 'PATCH' ? 'Patch' : 'Delete'}.new(uri)\nreq['xc-token'] = '<YOUR_API_TOKEN>'\nreq['Content-Type'] = 'application/json'${hasBody ? `\nreq.body = '${JSON.stringify({ Title: 'New ERP Item' })}'` : ''}\nres = Net::HTTP.start(uri.hostname, uri.port) { |http| http.request(req) }\nputs res.body`;

    case 'Java':
      return `HttpClient client = HttpClient.newHttpClient();\nHttpRequest request = HttpRequest.newBuilder()\n  .uri(URI.create("${url}"))\n  .header("xc-token", "<YOUR_API_TOKEN>")\n  .header("Content-Type", "application/json")\n  .method("${method}", ${hasBody ? `HttpRequest.BodyPublishers.ofString("{\\"Title\\":\\"New ERP Item\\"}")` : 'HttpRequest.BodyPublishers.noBody()'})\n  .build();\nHttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());\nSystem.out.println(response.body());`;

    case 'C':
      return `CURL *curl = curl_easy_init();\ncurl_easy_setopt(curl, CURLOPT_CUSTOMREQUEST, "${method}");\ncurl_easy_setopt(curl, CURLOPT_URL, "${url}");\nstruct curl_slist *headers = NULL;\nheaders = curl_slist_append(headers, "xc-token: <YOUR_API_TOKEN>");\nheaders = curl_slist_append(headers, "Content-Type: application/json");\ncurl_easy_setopt(curl, CURLOPT_HTTPHEADER, headers);${hasBody ? `\ncurl_easy_setopt(curl, CURLOPT_POSTFIELDS, "{\\"Title\\":\\"New ERP Item\\"}");` : ''}\ncurl_easy_perform(curl);`;
  }
});

async function copyCode() {
  await navigator.clipboard.writeText(generatedSnippet.value);
  message.success('Copied');
}
</script>
