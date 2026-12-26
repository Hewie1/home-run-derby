#pragma once

#include "DiamondLive.h"
#include "CoreMinimal.h"
#include "GameFramework/Pawn.h"
#include "AtBatPawn.generated.h"

class UCameraComponent;
class USpringArmComponent;
class UStaticMeshComponent;

UCLASS()
class DIAMONDLIVE_API AAtBatPawn : public APawn
{
    GENERATED_BODY()

public:
    AAtBatPawn();
    virtual void Tick(float DeltaSeconds) override;
    virtual void SetupPlayerInputComponent(UInputComponent* PlayerInputComponent) override;

protected:
    UPROPERTY(VisibleAnywhere)
    USceneComponent* SceneRoot;

    UPROPERTY(VisibleAnywhere)
    USpringArmComponent* CameraBoom;

    UPROPERTY(VisibleAnywhere)
    UCameraComponent* PlateCamera;

    UPROPERTY(VisibleAnywhere)
    UStaticMeshComponent* Baseball;

    UStaticMeshComponent* AddBlock(FName Name, FVector Location, FVector Scale, FName MeshPath);
    void StartPitch();
    void Swing();
    void AddPciX(float Amount);
    void AddPciY(float Amount);

private:
    bool bPitchActive = false;
    float PitchDuration = 1.45f;
    float PitchStart = 0.0f;
    FVector2D PitchTarget;
    FVector2D PciPosition;

    void ResolvePitchAtPlate();
};
