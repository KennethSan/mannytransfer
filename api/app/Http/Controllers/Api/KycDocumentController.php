<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Kyc\UploadKycDocumentRequest;
use App\Models\AuditLog;
use App\Models\KycDocument;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class KycDocumentController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $documents = $request->user()
            ->kycDocuments()
            ->latest()
            ->get();

        return response()->json([
            'documents' => $documents,
        ]);
    }

    public function store(UploadKycDocumentRequest $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validated();

        $file = $data['document'];
        $disk = 'secure';
        $path = $file->store("kyc/{$user->id}", $disk);

        $document = KycDocument::create([
            'user_id' => $user->id,
            'doc_type' => $data['doc_type'],
            'storage_disk' => $disk,
            'file_path' => $path,
            'original_filename' => $file->getClientOriginalName(),
            'status' => 'pending',
            'notes' => $data['notes'] ?? null,
            'metadata' => [
                'mime_type' => $file->getClientMimeType(),
                'size' => $file->getSize(),
            ],
        ]);

        AuditLog::create([
            'actor_user_id' => $user->id,
            'action' => 'kyc.uploaded',
            'target_type' => KycDocument::class,
            'target_id' => $document->id,
            'ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json([
            'document' => $document,
        ], 201);
    }
}
